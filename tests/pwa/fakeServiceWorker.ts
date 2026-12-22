const absolute = (url: string) => new URL(url, 'https://example.org').href;

/**
 * One origin's service workers, after the Install, Try Activate and Activate steps of the Service
 * Worker specification, as far as the app sees them. The worker claims the page when it becomes
 * active (`clientsClaim` in vite.config.ts) and skips waiting only when told to (sw.js, "prompt").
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
  private readonly container: FakeContainer;

  constructor(container: FakeContainer) {
    super();
    this.container = container;
  }

  get newest(): FakeWorker | null {
    return this.installing ?? this.waiting ?? this.active;
  }

  update = (): Promise<void> => {
    this.updates++;
    if (this.container.registration !== this || !this.newest) {
      return Promise.reject(new DOMException('newestWorker is null', 'InvalidStateError'));
    }
    return this.look(this.newest.scriptURL);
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
    this.installing = new FakeWorker(this.server, scriptURL, () => this.activate());
    this.dispatchEvent(new Event('updatefound'));
    return Promise.resolve();
  }

  /** The download of the found version ends. */
  finishDownload(ok = true): void {
    const worker = this.installing;
    if (!worker) throw new Error('nothing is being downloaded');
    this.installing = null;
    if (!ok) {
      // without a version to fall back on the browser drops the whole registration
      if (this.active === null) this.container.forget(this);
      worker.become('redundant');
      return;
    }
    this.container.stored = true;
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
    worker.become('activated');
  }
}

export class FakeContainer extends EventTarget {
  controller: FakeWorker | null = null;
  registration = new FakeRegistration(this);
  registrations: Array<{ url: string; scope: string | undefined }> = [];
  /** The files of the app are in Cache Storage. Any page of the origin can delete them. */
  stored = false;

  /** A tablet where `version` is installed; `controlled`: this page came from it. */
  static installed(version: string, controlled = true, url = '/reading/sw.js'): FakeContainer {
    const container = new FakeContainer();
    const worker = new FakeWorker(version, absolute(url), () => undefined);
    worker.state = 'activated';
    container.registration.active = worker;
    container.registration.server = version;
    container.stored = true;
    if (controlled) container.controller = worker;
    return container;
  }

  register = async (url: string, options?: { scope?: string }): Promise<FakeRegistration> => {
    this.registrations.push({ url, scope: options?.scope });
    // the address of the newest worker: the registration comes without the network
    if (this.registration.newest?.scriptURL !== absolute(url)) {
      await this.registration.look(absolute(url));
    }
    return this.registration;
  };

  /** Every window of the app was closed: a waiting worker takes over before the next launch. */
  reopened(): FakeContainer {
    const { server } = this.registration;
    const { version, scriptURL } = (this.registration.waiting ?? this.registration.active)!;
    const next = FakeContainer.installed(version, true, scriptURL);
    next.registration.server = server;
    next.stored = this.stored;
    return next;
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
