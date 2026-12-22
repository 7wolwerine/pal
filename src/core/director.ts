/**
 * The Director runs scenes one after another. It also guards the one rule the
 * whole game depends on: the reveal is the last thing the player sees, and
 * nothing before it may give the game away.
 */

export type Cleanup = () => void;

export interface Scene<C> {
  readonly id: string;
  /** Marks the reveal. Exactly one scene has it, and it must be the last one. */
  readonly final?: boolean;
  /** Builds the scene. Call `done` once when the player has finished it. */
  mount(ctx: C, done: () => void): Cleanup | void;
}

export class Director<C, S extends Scene<C> = Scene<C>> {
  readonly #scenes: readonly S[];
  readonly #ctx: C;
  readonly #onEnter: (scene: S) => void;
  readonly #onError: (error: unknown) => void;
  #index = -1;
  #cleanup: Cleanup | void = undefined;
  /** Counts scene runs. Every #enter gets its own number, so a done() from an older run, even of the same scene, is told apart from the current one. */
  #run = 0;

  /**
   * `onEnter` runs before each scene is built. `onError` is told when a scene throws while it is
   * being built or taken down; without it the error is thrown on.
   */
  constructor(
    scenes: readonly S[],
    ctx: C,
    onEnter: (scene: S) => void = () => {},
    onError: (error: unknown) => void = (error) => {
      throw error;
    },
  ) {
    if (scenes.length === 0) throw new Error('Director needs at least one scene.');
    const ids = new Set(scenes.map((s) => s.id));
    if (ids.size !== scenes.length) throw new Error('Scene ids must be unique.');
    const finals = scenes.filter((s) => s.final);
    if (finals.length !== 1) throw new Error('Exactly one scene must be final (the reveal).');
    if (!scenes[scenes.length - 1]?.final) throw new Error('The reveal must be the last scene.');
    this.#scenes = scenes;
    this.#ctx = ctx;
    this.#onEnter = onEnter;
    this.#onError = onError;
  }

  get currentId(): string | undefined {
    return this.#scenes[this.#index]?.id;
  }

  get sceneIds(): string[] {
    return this.#scenes.map((s) => s.id);
  }

  start(): void {
    this.#enter(0);
  }

  /**
   * Opens a scene out of order, tearing down the current one first. This is
   * reachable in the shipped build: the ?debug arrows, ?scene=<id> and the
   * cheat console's edit mode all go through it (debug.ts). Scene
   * cleanups must therefore hold up to a jump at any moment.
   */
  jumpTo(id: string): void {
    const index = this.#scenes.findIndex((s) => s.id === id);
    if (index < 0) throw new Error(`Unknown scene "${id}".`);
    this.#enter(index);
  }

  /** The scene after the current one, unless this is the last. */
  skip(): void {
    if (this.#index < this.#scenes.length - 1) this.#enter(this.#index + 1);
  }

  /** Runs one half of a scene change; what it throws goes to `onError` and the game goes on. */
  #guard<T>(step: () => T): T | undefined {
    try {
      return step();
    } catch (error) {
      this.#onError(error);
      return undefined;
    }
  }

  #enter(index: number): void {
    // Claim this run first, so anything the old scene does while it is being
    // torn down (such as calling its own done()) already counts as stale.
    const run = ++this.#run;
    const previous = this.#cleanup;
    this.#cleanup = undefined;
    // A scene that fails to clean up after itself must not keep the next one from starting.
    // Handed over as it is: a closure over it would live on in the next scene's done() and keep
    // every scene played so far in memory.
    if (previous) this.#guard(previous);
    // The old cleanup started another scene change itself; that one wins.
    if (this.#run !== run) return;
    this.#index = index;
    const scene = this.#scenes[index];
    if (!scene) return;
    this.#guard(() => this.#onEnter(scene));
    let finished = false;
    const cleanup = this.#guard(() =>
      scene.mount(this.#ctx, () => {
        // A run may only finish once, and only while it is still the current
        // run. Re-entering the same scene starts a new run, so an old done()
        // from before the jump no longer counts.
        if (finished || this.#run !== run) return;
        finished = true;
        if (!scene.final) this.#enter(index + 1);
      }),
    );
    // If the scene finished inside mount, the next scene is already running
    // and owns #cleanup. This run's cleanup was never stored, so run it now:
    // every run is cleaned up exactly once.
    if (this.#run === run) this.#cleanup = cleanup;
    else if (cleanup) this.#guard(cleanup);
  }
}
