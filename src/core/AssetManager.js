/**
 * Manifest-driven asset loader supporting image assets, raw/decoded audio buffers,
 * and cached procedural offscreen canvas textures.
 */
export class AssetManager {
  /**
   * @param {import('../config/gameConfig.js').GAME_CONFIG} config
   * @param {import('./EventBus.js').EventBus} eventBus
   */
  constructor(config, eventBus) {
    this.config = config;
    this.eventBus = eventBus;

    /** @type {Map<string, any>} */
    this.registry = new Map();
    /** @type {Map<string, ArrayBuffer>} */
    this.rawAudioBuffers = new Map();
    /** @type {Map<string, Function>} */
    this.proceduralGenerators = new Map();
    /** @type {Map<string, Promise<any>>} */
    this._inFlight = new Map();
    /** @type {Map<string, Promise<AudioBuffer | null>>} */
    this._decodingAudio = new Map();

    this._registerBuiltInGenerators();
  }

  /**
   * Register a custom procedural asset generator returning an HTMLCanvasElement.
   * @param {string} key
   * @param {(entry: Object, config: Object) => HTMLCanvasElement} generator
   */
  registerGenerator(key, generator) {
    if (typeof generator !== 'function') {
      throw new TypeError(`Procedural generator for "${key}" must be a function.`);
    }
    this.proceduralGenerators.set(key, generator);
  }

  /**
   * Load all assets defined in a manifest array and emit progress events.
   * @param {Array<Object>} [manifest=this.config.ASSETS.manifest]
   * @returns {Promise<{ loaded: number, total: number, failed: Array<string> }>}
   */
  async loadManifest(manifest = this.config.ASSETS.manifest) {
    const total = manifest.length;
    let loaded = 0;
    const failed = [];

    if (total === 0) {
      this.eventBus.emit('assets:ready', { loaded: 0, total: 0, failed });
      return { loaded: 0, total: 0, failed };
    }

    const tasks = manifest.map(async (entry) => {
      try {
        const asset = await this._loadEntry(entry);
        this.registry.set(entry.key, asset);
      } catch (error) {
        failed.push(entry.key);
        this.eventBus.emit('assets:error', { key: entry.key, error });
      } finally {
        loaded += 1;
        this.eventBus.emit('assets:progress', {
          key: entry.key,
          loaded,
          total,
          progress: loaded / total,
        });
      }
    });

    await Promise.all(tasks);
    const summary = { loaded: total - failed.length, total, failed };
    this.eventBus.emit('assets:ready', summary);
    return summary;
  }

  /**
   * Retrieve a preloaded asset by key.
   * @param {string} key
   * @returns {any}
   */
  get(key) {
    return this.registry.get(key) ?? null;
  }

  /**
   * Check whether an asset key has been loaded and cached.
   * @param {string} key
   * @returns {boolean}
   */
  has(key) {
    return this.registry.has(key);
  }

  /**
   * Decode a fetched audio asset into an AudioBuffer once an AudioContext is available.
   * @param {string} key
   * @param {AudioContext} audioContext
   * @returns {Promise<AudioBuffer | null>}
   */
  async decodeAudio(key, audioContext) {
    const cached = this.registry.get(key);
    if (cached && typeof AudioBuffer !== 'undefined' && cached instanceof AudioBuffer) {
      return cached;
    }

    const pendingDecode = this._decodingAudio.get(key);
    if (pendingDecode) {
      return pendingDecode;
    }

    const raw = this.rawAudioBuffers.get(key);
    if (!raw || !audioContext) return null;

    const task = audioContext
      .decodeAudioData(raw.slice(0))
      .then((decoded) => {
        this.registry.set(key, decoded);
        this.rawAudioBuffers.delete(key);
        return decoded;
      })
      .finally(() => {
        this._decodingAudio.delete(key);
      });

    this._decodingAudio.set(key, task);
    return task;
  }

  /**
   * Dispatch loading based on asset entry type with in-flight deduplication.
   * @param {Object} entry
   * @returns {Promise<any>}
   */
  async _loadEntry(entry) {
    if (this.registry.has(entry.key)) {
      return this.registry.get(entry.key);
    }

    const existing = this._inFlight.get(entry.key);
    if (existing) {
      return existing;
    }

    let promise;
    switch (entry.type) {
      case 'image':
        promise = this._loadImage(entry.src);
        break;
      case 'audio':
        promise = this._loadAudioRaw(entry.key, entry.src);
        break;
      case 'procedural':
        promise = Promise.resolve(this._buildProceduralTexture(entry));
        break;
      default:
        throw new Error(`Unsupported asset type "${entry.type}" for key "${entry.key}".`);
    }

    const tracked = promise.finally(() => {
      this._inFlight.delete(entry.key);
    });
    this._inFlight.set(entry.key, tracked);
    return tracked;
  }

  /**
   * Load and decode an image element cleanly.
   * @param {string} src
   * @returns {Promise<HTMLImageElement>}
   */
  _loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = async () => {
        if (typeof img.decode === 'function') {
          try {
            await img.decode();
          } catch {
            // SVG or already-rasterized images can reject decode() harmlessly in some browsers.
          }
        }
        resolve(img);
      };
      img.onerror = () => reject(new Error(`Failed to load image asset: ${src}`));
      img.src = src;
    });
  }

  /**
   * Fetch audio bytes into memory without requiring immediate AudioContext unlock.
   * @param {string} key
   * @param {string} src
   * @returns {Promise<ArrayBuffer>}
   */
  async _loadAudioRaw(key, src) {
    const response = await fetch(src);
    if (!response.ok) {
      throw new Error(`Failed to fetch audio asset "${src}" (${response.status})`);
    }
    const buffer = await response.arrayBuffer();
    this.rawAudioBuffers.set(key, buffer);
    return buffer;
  }

  /**
   * Generate an offscreen canvas texture via a registered procedural generator.
   * @param {Object} entry
   * @returns {HTMLCanvasElement}
   */
  _buildProceduralTexture(entry) {
    const generator = this.proceduralGenerators.get(entry.key);
    if (!generator) {
      throw new Error(`No procedural generator registered for "${entry.key}".`);
    }
    return generator(entry, this.config);
  }

  /**
   * Register Phase 1 conservatory canvas foundation textures.
   */
  _registerBuiltInGenerators() {
    this.registerGenerator('conservatory-vignette', (entry, config) => {
      const canvas = document.createElement('canvas');
      canvas.width = entry.width || 512;
      canvas.height = entry.height || 512;
      const ctx = canvas.getContext('2d');

      const cx = canvas.width * 0.5;
      const cy = canvas.height * 0.5;
      const radius = Math.max(cx, cy) * 1.1;

      const grad = ctx.createRadialGradient(cx, cy, radius * 0.25, cx, cy, radius);
      grad.addColorStop(0, 'rgba(19, 66, 50, 0)');
      grad.addColorStop(0.65, 'rgba(7, 29, 21, 0.28)');
      grad.addColorStop(1, config.PALETTE.emerald.abyss);

      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return canvas;
    });

    this.registerGenerator('filigree-corner', (entry, config) => {
      const size = entry.width || 128;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');

      ctx.strokeStyle = config.PALETTE.gold.antique;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.72;

      // Architectural brass frame corner bracket + delicate botanical curl
      ctx.beginPath();
      ctx.moveTo(10, size * 0.62);
      ctx.lineTo(10, 10);
      ctx.lineTo(size * 0.62, 10);
      ctx.stroke();

      ctx.lineWidth = 1.1;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(18, size * 0.44);
      ctx.quadraticCurveTo(18, 18, size * 0.44, 18);
      ctx.stroke();

      // Corner botanical leaf diamond
      ctx.fillStyle = config.PALETTE.gold.bright;
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.moveTo(10, 4);
      ctx.lineTo(15, 10);
      ctx.lineTo(10, 16);
      ctx.lineTo(5, 10);
      ctx.closePath();
      ctx.fill();

      return canvas;
    });
  }
}

