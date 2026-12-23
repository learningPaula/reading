import type { Stored } from '../../src/pwa/stored';

const absolute = (url: string) => new URL(url, 'https://example.org').href;

/**
 * One origin's service workers, after the Install, Try Activate and Activate steps of the Service
 * Worker specification, as far as the app sees them. The worker claims the page when it becomes
 * active (`clientsClaim` in src/pwa/sw.ts) and skips waiting only when told to (sw.js, "prompt").
 */
export class FakeWorker extends EventTarget {
  state: ServiceWorkerState = 'installing';
  readonly version: string;
  readonly scriptURL: string;
  private readonly onSkipWaiting: () => void;

  constructor(version: string, scriptURL: string, onSkipWaiting: () => void) {
    super();
    this.version = version;
    this.scriptURL = scriptURL;
    this.onSkipWaiting = onSkipWaiting;
  }

  become(state: ServiceWorkerState): void {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }

  postMessage(message: { type?: string }): void {
    if (message.type === 'SKIP_WAITING') this.onSkipWaiting();
  }
}

export class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = null;
  /** The version on the server; null: the server cannot be reached. */
  server: string | null = 'v1';
  updates = 0;
  /** The running download. While it lasts, the browsers answer nobody who asks for a new version. */
  running: Promise<void> = Promise.resolve();
  /** A check found it, not a registration. */
  isUpdate = false;
  private end: () => void = () => undefined;
  private readonly container: FakeContainer;

  constructor(container: FakeContainer) {
    super();
    this.container = container;
  }

  get newest(): FakeWorker | null {
    return this.installing ?? this.waiting ?? this.active;
  }

  update = async (): Promise<void> => {
    this.updates++;
    // Chromium takes this check for the one that found the running download: it has its answer.
    if (this.container.isChromium && this.installing && this.isUpdate) return;
    const known = this.newest?.scriptURL;
    await this.running;
    if (this.container.registration !== this || !this.newest) {
      throw new DOMException('newestWorker is null', 'InvalidStateError');
    }
    // WebKit remembers the address that was the newest one when the page asked.
    if (!this.container.isChromium && this.newest.scriptURL !== known) {
      throw new TypeError('the newest worker has a different script URL');
    }
    await this.look(this.newest.scriptURL);
    this.isUpdate = true;
  };

  /**
   * Resolves when a found worker starts to install, like the browsers. New is a worker with other
   * bytes or from another address.
   */
  look(scriptURL: string): Promise<void> {
    if (this.server === null) return Promise.reject(new TypeError('Failed to fetch'));
    if (this.newest?.version === this.server && this.newest.scriptURL === scriptURL) {
      return Promise.resolve();
    }
    this.install(this.like({ version: this.server, scriptURL, state: 'installing' }));
    this.dispatchEvent(new Event('updatefound'));
    return Promise.resolve();
  }

  install(worker: FakeWorker): void {
    this.installing = worker;
    this.isUpdate = false;
    this.running = new Promise((resolve) => (this.end = resolve));
  }

  /**
   * The process of a page ends, and the download with it (WebKit: little memory, a closed tab). The
   * worker stays "installing", and nothing waits for it.
   */
  orphan(): void {
    this.end();
  }

  like({ version, scriptURL, state }: Pick<FakeWorker, 'version' | 'scriptURL' | 'state'>) {
    const worker = new FakeWorker(version, scriptURL, () => {
      if (this.waiting === worker) this.activate();
    });
    worker.state = state;
    return worker;
  }

  /** The download of the found version ends. */
  finishDownload(ok = true): void {
    const worker = this.installing;
    if (!worker) throw new Error('nothing is being downloaded');
    this.installing = null;
    this.end();
    if (!ok) {
      // without a version to fall back on the browser drops the whole registration
      if (this.active === null) this.container.forget(this);
      worker.become('redundant');
      return;
    }
    this.container.files.add(worker.version);
    this.waiting?.become('redundant');
    this.waiting = worker;
    worker.become('installed');
    if (this.active === null) this.activate();
  }

  activate(): void {
    const worker = this.waiting;
    if (!worker) return;
    this.active?.become('redundant');
    this.waiting = null;
    this.active = worker;
    worker.become('activating');
    this.container.controlBy(worker);
    if (!this.container.isChromium) this.finishActivation();
  }

  /**
   * The files of other versions go after the change of the worker, in Chromium a second later. (Our
   * worker spares those of a newer version: `deleteOthers` in src/pwa/stored.ts. This one does not.)
   */
  finishActivation(): void {
    const { files } = this.container;
    for (const version of files) if (version !== this.active?.version) files.delete(version);
    this.active?.become('activated');
  }
}

export class FakeContainer extends EventTarget {
  /** Two things that Chromium does in its own way: `update` and `finishActivation` above. */
  isChromium = false;
  controller: FakeWorker | null = null;
  registration = new FakeRegistration(this);
  registrations: Array<{ url: string; scope: string | undefined }> = [];
  /** The versions that Cache Storage has complete. Any page of the origin can delete them. */
  files = new Set<string>();
  private unregistered: FakeRegistration | null = null;

  /** A tablet where `version` is installed; `controlled`: this page came from it. */
  static installed(version: string, controlled = true, url = '/reading/sw.js'): FakeContainer {
    const container = new FakeContainer();
    const worker = new FakeWorker(version, absolute(url), () => undefined);
    worker.state = 'activated';
    container.registration.active = worker;
    container.registration.server = version;
    container.files.add(version);
    if (controlled) container.controller = worker;
    return container;
  }

  /** The version that opens now: the one of the worker, or without its files the server's. */
  get opens(): string | null {
    const { version } = this.controller ?? {};
    if (version !== undefined && this.files.has(version)) return version;
    return this.registration.server;
  }

  /**
   * What a page of `version` finds now (src/pwa/stored.ts): older versions are of no use to it. The
   * answer comes later than the one to a registration.
   */
  async whatIsStored(version: string): Promise<Stored> {
    const newest = [...this.files].sort().at(-1) ?? '';
    const found = newest < version ? 'none' : newest === version ? 'own' : 'other';
    for (let turn = 0; turn < 20; turn++) await Promise.resolve();
    return found;
  }

  getRegistration = (): Promise<FakeRegistration | undefined> =>
    Promise.resolve(this.registration.newest ? this.registration : undefined);

  register = async (url: string, options?: { scope?: string }): Promise<FakeRegistration> => {
    this.registrations.push({ url, scope: options?.scope });
    if (this.unregistered) {
      this.registration = this.unregistered;
      this.unregistered = null;
    }
    if (this.isChromium && this.registration.isUpdate) await this.registration.running;
    // the address of the newest worker: the registration comes without the network
    if (this.registration.newest?.scriptURL !== absolute(url)) {
      await this.registration.look(absolute(url));
    }
    return this.registration;
  };

  /**
   * The next launch: a page with objects of its own. A waiting worker has taken over, unless another
   * window was open all the time. A download goes on without a page.
   */
  reopened({ windowLeft = false } = {}): FakeContainer {
    const { installing, waiting, active, server } = this.registration;
    const running = (windowLeft ? active : (waiting ?? active))!;
    const next = FakeContainer.installed(running.version, true, running.scriptURL);
    next.registration.server = server;
    const kept = [...this.files].filter((version) => windowLeft || version === running.version);
    next.files = new Set(kept);
    if (windowLeft && waiting) next.registration.waiting = next.registration.like(waiting);
    if (installing) next.registration.install(next.registration.like(installing));
    return next;
  }

  /**
   * Another page of the address unregisters every worker it finds. This page keeps the one it has,
   * but nothing can be asked of it. When the app registers again, Chromium gives the old
   * registration back, and WebKit begins with a new one.
   */
  unregister({ comesBack }: { comesBack: boolean }): void {
    const { registration } = this;
    this.forget(registration);
    if (comesBack) this.unregistered = registration;
  }

  /**
   * iPadOS ends WebKit's network process while the app is in the background. The registration is read
   * from the disk again: the version that waited is active at once, without its `activate` step, so
   * no files are deleted. The page keeps its old objects, and no event tells it.
   */
  restarted(): void {
    const { waiting, active } = this.registration;
    this.forget(this.registration);
    this.registration.active = this.registration.like({
      ...(waiting ?? active)!,
      state: 'activated',
    });
  }

  /** The page's old object stays, but it is dead: only register() makes a new one. */
  forget({ server }: FakeRegistration): void {
    this.registration = new FakeRegistration(this);
    this.registration.server = server;
  }

  controlBy(worker: FakeWorker): void {
    this.controller = worker;
    this.dispatchEvent(new Event('controllerchange'));
  }
}
