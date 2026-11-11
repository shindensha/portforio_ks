import { cloneStreamMonitorProgress as is, cloneResponseMonitorProgress as os, ProgressTracker as ns } from "@php-wasm/progress";
import { randomFilename as Qe, joinPaths as G, randomString as as, phpVars as Jr, phpVar as ce, dirname as Pr, basename as Le, Semaphore as kt, resolvePathUnder as ps, normalizePath as ls } from "@php-wasm/util";
import { writeFiles as Zr, LatestSupportedPHPVersion as Gr, AllPHPVersions as Xe } from "@php-wasm/universal";
import { resolveCommitHash as us, listGitFiles as fs, listDescendantFiles as cs, sparseCheckout as ds, createDotGitDirectory as ms, GitAuthenticationError as dt, OverlayFilesystem as ys, InMemoryFilesystem as hs, FetchFilesystem as gs, ZipFilesystem as _s, ChrootFilesystem as ws } from "@wp-playground/storage";
import { fetchWithCorsProxy as bs } from "@php-wasm/web-service-worker";
import { encodeZip as vs, collectFile as Ps, StreamedFile as $s } from "@php-wasm/stream-compression";
import { logger as ae } from "@php-wasm/logger";
import { defineWpConfigConstants as Os, PLAYGROUND_MANAGED_DB_PHP_MARKER as ks, ensureWpConfig as Es, getWordPressStableVersions as Ts, resolveWordPressRelease as Rs } from "@wp-playground/wordpress";
import { unzipFile as Qr, RecommendedPHPVersion as Br } from "@wp-playground/common";
function Et(e) {
  return e && "read" in e && typeof e.read == "function";
}
async function Tt(e) {
  if (typeof e == "string") {
    let n;
    try {
      n = JSON.parse(e);
    } catch {
      throw new Error("Raw JSON input must be valid JSON.");
    }
    if (!n || typeof n != "object" || Array.isArray(n))
      throw new Error(
        "Raw JSON input must contain a Blueprint declaration object."
      );
    return n;
  }
  if (!Et(e))
    return e;
  const o = await (await e.read("blueprint.json")).text();
  return JSON.parse(o);
}
class $r {
  static async create(t) {
    const o = await Tt(t), n = Et(t) ? t : void 0;
    return $r.createFromDeclaration(o, n);
  }
  static createFromDeclaration(t, o = void 0) {
    return new $r(
      t,
      o,
      t.version || 1
    );
  }
  constructor(t, o, n) {
    this.declaration = t, this.bundle = o, this.version = n;
  }
  getVersion() {
    return this.version;
  }
  getDeclaration() {
    return this.declaration;
  }
  isBundle() {
    return this.bundle !== void 0;
  }
  getBundle() {
    return this.bundle;
  }
  getBlueprint() {
    return this.getBundle() || this.getDeclaration();
  }
}
function Er(e) {
  const t = e.split(".").shift().replace(/-/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}
const Ss = `Blueprint resource of type "bundled" requires a filesystem.

This Blueprint refers to files that should be bundled with it (like images, plugins, or themes), but the filesystem needed to access these files is not available. This usually happens when:

1. You're trying to load a Blueprint as a standalone JSON file that was meant to be part of a bundle
2. The Blueprint was not packaged correctly as a blueprint.zip file

To fix this:
• If you're loading from a URL, make sure all referenced files are accessible relative to the Blueprint file
• If you're using a blueprint.zip file, ensure it contains all the files referenced in the Blueprint
• Check that the "resource": "bundled" references in your Blueprint match actual files in your bundle

Learn more about Blueprint resources: https://wordpress.github.io/wordpress-playground/blueprints/data-format#resources`;
class As extends Error {
  constructor(t = Ss) {
    super(t), this.name = "BlueprintFilesystemRequiredError";
  }
}
class xr extends Error {
  constructor(t, o, n) {
    super(t, n), this.name = "ResourceDownloadError", this.url = o;
  }
}
const js = [
  "vfs",
  "literal",
  "wordpress.org/themes",
  "wordpress.org/plugins",
  "url",
  "git:directory",
  "bundled",
  "zip"
];
function qs(e) {
  return e && typeof e == "object" && typeof e.resource == "string" && js.includes(e.resource);
}
function Ls(e) {
  try {
    return new URL(e).hostname === "github-proxy.com";
  } catch {
    return !1;
  }
}
function Ns(e) {
  let t;
  try {
    t = new URL(e);
  } catch {
    return null;
  }
  if (t.hostname !== "github-proxy.com")
    return null;
  const o = t.pathname.slice(1);
  if (o.startsWith("https://github.com/") || o.startsWith("http://github.com/"))
    return { resource: "url", url: o };
  const n = t.searchParams, l = n.get("repo");
  if (!l)
    return null;
  const s = n.get("release"), r = n.get("asset");
  if (s && r) {
    const q = s === "latest" ? "releases/latest/download" : `releases/download/${s}`;
    return {
      resource: "url",
      url: `https://github.com/${l}/${q}/${r}`
    };
  }
  let u, f;
  const h = n.get("pr"), _ = n.get("commit"), y = n.get("branch");
  h ? u = `refs/pull/${h}/head` : _ ? (u = _, f = "commit") : s ? (u = s, f = "tag") : u = y || "HEAD";
  const P = n.get("directory");
  return {
    resource: "zip",
    inner: {
      resource: "git:directory",
      url: `https://github.com/${l}`,
      ref: u,
      ...f && { refType: f },
      ...P && { path: P }
    }
  };
}
class ge {
  get progress() {
    return this._progress;
  }
  set progress(t) {
    this._progress = t;
  }
  setPlayground(t) {
    this.playground = t;
  }
  /** Whether this Resource is loaded asynchronously */
  get isAsync() {
    return !1;
  }
  /**
   * Creates a new Resource based on the given file reference
   *
   * @param ref The file reference to create the Resource for
   * @param options Additional options for the Resource
   * @returns A new Resource instance
   */
  static create(t, {
    semaphore: o,
    progress: n,
    corsProxy: l,
    streamBundledFile: s,
    gitAdditionalHeadersCallback: r
  }) {
    if (t.resource === "url" && Ls(t.url)) {
      const f = Ns(t.url);
      f && (console.warn(
        `[Blueprints] github-proxy.com is deprecated and will stop working soon. The URL "${t.url}" has been automatically converted to a ${f.resource} resource. Please update your Blueprint to use native resource types. See: https://wordpress.github.io/wordpress-playground/blueprints/steps/resources`
      ), t = f);
    }
    let u;
    switch (t.resource) {
      case "vfs":
        u = new xs(t, n);
        break;
      case "literal":
        u = new Fs(t, n);
        break;
      case "wordpress.org/themes":
        u = new Ms(t, n);
        break;
      case "wordpress.org/plugins":
        u = new Vs(t, n);
        break;
      case "url":
        u = new Us(t, n, { corsProxy: l });
        break;
      case "git:directory":
        u = new Ws(t, n, {
          corsProxy: l,
          additionalHeaders: r
        });
        break;
      case "literal:directory":
        u = new Bs(t, n);
        break;
      case "bundled":
        if (!s)
          throw new As();
        u = new Ys(
          t,
          s,
          n
        );
        break;
      case "zip": {
        const f = ge.create(t.inner, {
          semaphore: o,
          progress: n,
          corsProxy: l,
          streamBundledFile: s,
          gitAdditionalHeadersCallback: r
        });
        u = new Js(t, f, n);
        break;
      }
      default:
        throw new Error(
          `Unknown resource type: ${t.resource}`
        );
    }
    return o && (u = new Hs(u, o)), new zs(u);
  }
}
class Rt extends ge {
  constructor(t) {
    super(), this.resource = t;
  }
  /** @inheritDoc */
  get progress() {
    return this.resource.progress;
  }
  /** @inheritDoc */
  set progress(t) {
    this.resource.progress = t;
  }
  /** @inheritDoc */
  get name() {
    return this.resource.name;
  }
  /** @inheritDoc */
  get isAsync() {
    return this.resource.isAsync;
  }
  /** @inheritDoc */
  setPlayground(t) {
    this.resource.setPlayground(t);
  }
}
class xs extends ge {
  /**
   * Creates a new instance of `VFSResource`.
   * @param playground The playground client.
   * @param resource The VFS reference.
   * @param progress The progress tracker.
   */
  constructor(t, o) {
    super(), this.resource = t, this._progress = o;
  }
  /** @inheritDoc */
  async resolve() {
    var o;
    const t = await this.playground.readFileAsBuffer(
      this.resource.path
    );
    return (o = this.progress) == null || o.set(100), new File([t], this.name);
  }
  /** @inheritDoc */
  get name() {
    return this.resource.path.split("/").pop() || "";
  }
}
class Fs extends ge {
  /**
   * Creates a new instance of `LiteralResource`.
   * @param resource The literal reference.
   * @param progress The progress tracker.
   */
  constructor(t, o) {
    super(), this.resource = t, this._progress = o;
  }
  /** @inheritDoc */
  async resolve() {
    var t;
    return (t = this.progress) == null || t.set(100), new File([this.resource.contents], this.resource.name);
  }
  /** @inheritDoc */
  get name() {
    return this.resource.name;
  }
}
class Xr extends ge {
  /**
   * Creates a new instance of `FetchResource`.
   * @param progress The progress tracker.
   */
  constructor(t, o) {
    super(), this._progress = t, this.corsProxy = o;
  }
  /** @inheritDoc */
  async resolve() {
    var o, n, l;
    (o = this.progress) == null || o.setCaption(this.caption);
    const t = this.getURL();
    try {
      let s = await bs(
        t,
        void 0,
        this.corsProxy,
        await ((n = this.playground) == null ? void 0 : n.absoluteUrl)
      );
      if (!s.ok)
        throw new xr(
          `Could not download "${t}"`,
          t
        );
      if (s = await os(
        s,
        ((l = this.progress) == null ? void 0 : l.loadingListener) ?? Is
      ), s.status !== 200)
        throw new xr(
          `Could not download "${t}"`,
          t
        );
      const r = this.name || Cs(
        s.headers.get("content-disposition") || ""
      ) || encodeURIComponent(t);
      return new File([await s.arrayBuffer()], r);
    } catch (s) {
      throw new xr(
        `Could not download "${t}".

Confirm that the URL is correct, the server is reachable, and the file is actually served at that URL. Original error: 
 ${s}`,
        t,
        { cause: s }
      );
    }
  }
  /**
   * Gets the caption for the progress tracker.
   * @returns The caption.
   */
  get caption() {
    return `Downloading ${this.name}`;
  }
  /** @inheritDoc */
  get name() {
    try {
      return new URL(this.getURL(), "http://example.com").pathname.split("/").pop();
    } catch {
      return this.getURL();
    }
  }
  /** @inheritDoc */
  get isAsync() {
    return !0;
  }
}
function Cs(e) {
  if (!e)
    return null;
  const t = e.match(/filename\*?=([^;]+)/i);
  if (!t)
    return null;
  let o = t[1].trim();
  if ((o.startsWith('"') && o.endsWith('"') || o.startsWith("'") && o.endsWith("'")) && (o = o.slice(1, -1)), t[0].includes("filename*")) {
    const n = o.match(/^[^']*'[^']*'(.+)$/);
    if (n)
      try {
        o = decodeURIComponent(n[1]);
      } catch {
      }
  }
  return o;
}
const Is = () => {
};
class Us extends Xr {
  /**
   * Creates a new instance of `UrlResource`.
   * @param resource The URL reference.
   * @param progress The progress tracker.
   */
  constructor(t, o, n) {
    if (super(o, n == null ? void 0 : n.corsProxy), this.resource = t, this.options = n, this.resource.url.startsWith("https://github.com/")) {
      const l = this.resource.url.match(
        /^https:\/\/github\.com\/(?<owner>[^/]+)\/(?<repo>[^/]+)\/(?:blob|raw)\/(?<branch>[^/]+)\/(?<path>.+[^/])$/
      );
      l != null && l.groups && (this.resource = {
        ...this.resource,
        url: `https://raw.githubusercontent.com/${l.groups.owner}/${l.groups.repo}/${l.groups.branch}/${l.groups.path}`
      });
    }
  }
  /** @inheritDoc */
  getURL() {
    return this.resource.url;
  }
  /** @inheritDoc */
  get caption() {
    return this.resource.caption ?? super.caption;
  }
}
class Ws extends ge {
  constructor(t, o, n) {
    super(), this.reference = t, this._progress = o, this.options = n;
  }
  async resolve() {
    var n, l, s;
    const t = ((l = (n = this.options) == null ? void 0 : n.additionalHeaders) == null ? void 0 : l.call(n, this.reference.url)) ?? {}, o = (s = this.options) != null && s.corsProxy ? `${this.options.corsProxy}${this.reference.url}` : this.reference.url;
    try {
      const r = await us(
        o,
        {
          value: this.reference.ref,
          type: this.reference.refType ?? "infer"
        },
        t
      ), u = await fs(
        o,
        r,
        t
      ), f = (this.reference.path ?? "").replace(
        /^\/+/,
        ""
      ), h = cs(u, f), _ = await ds(
        o,
        r,
        h,
        {
          withObjects: this.reference[".git"],
          additionalHeaders: t
        }
      );
      let y = _.files;
      return y = Ds(
        y,
        (P) => P.substring(f.length).replace(/^\/+/, "")
      ), this.reference[".git"] && (y = {
        ...await ms({
          repoUrl: this.reference.url,
          commitHash: r,
          ref: this.reference.ref,
          refType: this.reference.refType,
          objects: _.objects ?? [],
          fileOids: _.fileOids ?? {},
          pathPrefix: f
        }),
        ...y
      }), {
        name: this.filename,
        files: y
      };
    } catch (r) {
      throw r instanceof dt ? new dt(
        this.reference.url,
        r.status
      ) : r;
    }
  }
  /**
   * Generate a nice, non-empty filename – the installPlugin step depends on it.
   */
  get filename() {
    return this.name.replaceAll(/[^a-zA-Z0-9-.]/g, "-").replaceAll(/-+/g, "-").replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, "") || Qe();
  }
  /** @inheritDoc */
  get name() {
    var t;
    return [
      this.reference.url,
      this.reference.ref ? `(${this.reference.ref})` : "",
      (t = this.reference.path) != null && t.replace(/^\/+/, "") ? `at ${this.reference.path}` : ""
    ].filter((o) => o.length > 0).join(" ");
  }
}
function Ds(e, t) {
  return Object.fromEntries(
    Object.entries(e).map(([o, n]) => [t(o), n])
  );
}
class Bs extends ge {
  constructor(t, o) {
    super(), this.reference = t, this._progress = o;
  }
  async resolve() {
    return this.reference;
  }
  /** @inheritDoc */
  get name() {
    return this.reference.name;
  }
}
class Ms extends Xr {
  constructor(t, o) {
    super(o), this.resource = t;
  }
  get name() {
    return Er(this.resource.slug);
  }
  getURL() {
    return `https://downloads.wordpress.org/theme/${St(this.resource.slug)}`;
  }
}
class Vs extends Xr {
  constructor(t, o) {
    super(o), this.resource = t;
  }
  /** @inheritDoc */
  get name() {
    return Er(this.resource.slug);
  }
  /** @inheritDoc */
  getURL() {
    return `https://downloads.wordpress.org/plugin/${St(this.resource.slug)}`;
  }
}
function St(e) {
  return !e || e.endsWith(".zip") ? e : e + ".latest-stable.zip";
}
class zs extends Rt {
  /** @inheritDoc */
  async resolve() {
    return this.promise || (this.promise = this.resource.resolve()), this.promise;
  }
}
class Hs extends Rt {
  constructor(t, o) {
    super(t), this.semaphore = o;
  }
  /** @inheritDoc */
  async resolve() {
    return this.isAsync ? this.semaphore.run(() => this.resource.resolve()) : this.resource.resolve();
  }
}
class Ys extends ge {
  /**
   * Creates a new instance of `BlueprintResource`.
   * @param resource The blueprint reference.
   * @param filesystem The filesystem to read from.
   * @param progress The progress tracker.
   */
  constructor(t, o, n) {
    if (!o)
      throw new Error(
        `You are trying to run a Blueprint that refers to a bundled file ("blueprint" resource type), but you did not provide the rest of the bundle. This Blueprint won't work as a standalone JSON file. You'll need to load the entire bundle, e.g. a blueprint.zip file. Alternatively, you may try loading it directly from a URL or a local directory and Playground will try (with your permission) to source the missing files from paths relative to the blueprint file.`
      );
    super(), this.resource = t, this.streamBundledFile = o, this._progress = n;
  }
  /** @inheritDoc */
  async resolve() {
    var t, o, n;
    (t = this.progress) == null || t.set(0);
    try {
      const l = await this.streamBundledFile(this.resource.path), s = l.filesize;
      if (!s)
        return (o = this.progress) == null || o.set(100), l;
      const r = is(
        l.stream(),
        s,
        (u) => {
          var f;
          (f = this.progress) == null || f.set(
            u.detail.loaded / u.detail.total * 100
          );
        }
      );
      return new $s(r, this.name, {
        filesize: s
      });
    } catch (l) {
      throw (n = this.progress) == null || n.set(100), new Error(
        `Failed to read file from blueprint. This Blueprint refers to a resource of type "bundled" with path "${this.resource.path}" that was not available. Please ensure that the entire bundle, such as a blueprint.zip file, is loaded. If you are trying to load the Blueprint directly from a URL or a local directory, make sure that all the necessary files are accessible and located relative to the blueprint file. 

Error details: ${l instanceof Error ? l.message : String(l)}`,
        { cause: l }
      );
    }
  }
  /** @inheritDoc */
  get name() {
    return this.resource.path.split("/").pop() || "";
  }
  /** @inheritDoc */
  get isAsync() {
    return !0;
  }
}
class Js extends ge {
  constructor(t, o, n) {
    super(), this.reference = t, this.innerResource = o, this._progress = n;
  }
  /** @inheritDoc */
  async resolve() {
    var s, r;
    (s = this.progress) == null || s.setCaption(`Creating ZIP: ${this.name}`);
    const t = await this.innerResource.resolve();
    let o;
    t instanceof File ? o = [t] : o = Zs(t.files, t.name);
    const n = vs(o), l = await Ps(this.name, n);
    return (r = this.progress) == null || r.set(100), l;
  }
  /** @inheritDoc */
  get name() {
    if (this.reference.name)
      return this.reference.name;
    const t = this.innerResource.name;
    return t.endsWith(".zip") ? t : `${t}.zip`;
  }
  /** @inheritDoc */
  get isAsync() {
    return !0;
  }
}
function Zs(e, t) {
  const o = [];
  function n(l, s) {
    for (const [r, u] of Object.entries(l)) {
      const f = s ? `${s}/${r}` : r;
      u instanceof Uint8Array ? o.push(new File([u], `${t}/${f}`)) : typeof u == "string" ? o.push(
        new File(
          [new TextEncoder().encode(u)],
          `${t}/${f}`
        )
      ) : n(u, f);
    }
  }
  return n(e, ""), o;
}
const At = async (e, { pluginPath: t, pluginName: o }, n) => {
  n == null || n.tracker.setCaption(`Activating ${o || t}`);
  const l = await e.documentRoot, s = G(
    "/tmp",
    `playground-activate-plugin-${as(20, "")}.log`
  );
  let r = "";
  const f = await e.run({
    code: `<?php
			define( 'WP_ADMIN', true );
			require_once( getenv('DOCROOT') . "/wp-load.php" );
			require_once( getenv('DOCROOT') . "/wp-admin/includes/plugin.php" );

			// Force PHP errors to our scratch log for this request so the
			// JS caller can surface them when activation fails. This wins
			// over whatever WP_DEBUG_LOG resolved to during bootstrap.
			ini_set('log_errors', '1');
			ini_set('error_log', getenv('ACTIVATION_LOG'));

			// Set current user to admin
			wp_set_current_user( get_users(array('role' => 'Administrator') )[0]->ID );

			$plugin_path = getenv('PLUGIN_PATH');
			$response = false;
			if ( ! is_dir( $plugin_path)) {
				$response = activate_plugin($plugin_path);
			}

			// Activate plugin by name if activation by path wasn't successful
			if ( null !== $response ) {
				foreach ( ( glob( $plugin_path . '/*.php' ) ?: array() ) as $file ) {
					$info = get_plugin_data( $file, false, false );
					if ( ! empty( $info['Name'] ) ) {
						$response = activate_plugin( $file );
						break;
					}
				}
			}

			if ( is_wp_error($response) ) {
				die( $response->get_error_message() );
			} else if ( false === $response ) {
				die( "The activatePlugin step wasn't able to find the plugin $plugin_path." );
			}
		`,
    env: {
      PLUGIN_PATH: t,
      DOCROOT: l,
      ACTIVATION_LOG: s
    }
  }).finally(async () => {
    try {
      await e.fileExists(s) && (r = (await e.readFileAsText(s)).trim(), await e.unlink(s));
    } catch (k) {
      if (!Qs(k))
        throw k;
    }
  });
  f.text && ae.warn(
    `Plugin ${t} activation printed the following bytes: ${f.text}`
  );
  const _ = ((await e.run({
    code: `<?php
			ob_start();
			require_once( getenv( 'DOCROOT' ) . "/wp-load.php" );

			$plugin_directory = rtrim( WP_PLUGIN_DIR, '/' ) . '/';
			$relative_plugin_path = getenv( 'PLUGIN_PATH' );
			if (strpos($relative_plugin_path, $plugin_directory) === 0) {
				$relative_plugin_path = substr($relative_plugin_path, strlen($plugin_directory));
			}

			if ( is_dir( $plugin_directory . $relative_plugin_path ) ) {
				$relative_plugin_path = rtrim( $relative_plugin_path, '/' ) . '/';
			}

			$active_plugins = get_option( 'active_plugins' );
			if ( ! is_array( $active_plugins ) ) {
				$active_plugins = array();
			}
			ob_end_clean();

			/**
			 * Use a shutdown function to ensure the activation-related output comes
			 * last in stdout.
			 */
			register_shutdown_function( function() use ( $relative_plugin_path, $active_plugins ) {
				foreach ( $active_plugins as $plugin ) {
					if ( substr( $plugin, 0, strlen( $relative_plugin_path ) ) === $relative_plugin_path ) {
						die('{"success": true}');
						break;
					}
				}
				die('{"success": false}');
			});
		`,
    env: {
      DOCROOT: l,
      PLUGIN_PATH: t
    }
  })).text ?? "").trim();
  if (_.endsWith('{"success": true}'))
    return;
  _ !== '{"success": false}' && ae.debug(_);
  const y = [], P = (f.text ?? "").trim();
  throw P && y.push(`WordPress said: ${P}`), r && y.push(`PHP error log:
${r}`), y.push(
    `Response headers: ${JSON.stringify(
      f.headers,
      null,
      2
    )}`
  ), y.push(
    "If you need more context, check the Playground console (browser DevTools) or the CLI output where this Blueprint was run."
  ), new Error(
    `Plugin ${t} could not be activated.

${y.join(`

`)}`
  );
}, Gs = 44;
function Qs(e) {
  const t = e;
  return t.code === "ENOENT" || t.errno === Gs;
}
const jt = async (e, { themeFolderName: t }, o) => {
  o == null || o.tracker.setCaption(`Activating ${t}`);
  const n = await e.documentRoot, l = `${n}/wp-content/themes/${t}`;
  if (!await e.fileExists(l))
    throw new Error(`
			Couldn't activate theme ${t}.
			Theme not found at the provided theme path: ${l}.
			Check the theme path to ensure it's correct.
			If the theme is not installed, you can install it using the installTheme step.
			More info can be found in the Blueprint documentation: https://wordpress.github.io/wordpress-playground/blueprints/steps/#ActivateThemeStep
		`);
  const s = await e.run({
    code: `<?php
			define( 'WP_ADMIN', true );
			require_once( getenv('docroot') . "/wp-load.php" );

			// Set current user to admin
			wp_set_current_user( get_users(array('role' => 'Administrator') )[0]->ID );

			switch_theme( getenv('themeFolderName') );

			if( wp_get_theme()->get_stylesheet() !== getenv('themeFolderName') ) {
				throw new Exception( 'Theme ' . getenv('themeFolderName') . ' could not be activated.' );				
			}
			die('Theme activated successfully');
		`,
    env: {
      docroot: n,
      themeFolderName: t
    }
  });
  if (s.text !== "Theme activated successfully")
    throw ae.debug(s), new Error(
      `Theme ${t} could not be activated - WordPress exited with exit code ${s.exitCode}. Inspect the "debug" logs in the console for more details. Output headers: ${JSON.stringify(
        s.headers,
        null,
        2
      )}`
    );
}, Xs = async (e, { code: t }) => {
  let o = typeof t == "string" ? t : t.content;
  return (o.includes('"wordpress/wp-load.php"') || o.includes("'wordpress/wp-load.php'")) && (ae.error(
    `
It looks like you're trying to load WordPress using a relative path 'wordpress/wp-load.php'.

Playground recently changed the working directory from '/' to '/wordpress' to better mimic
how real web servers work. This means relative paths that used to work may no longer
point to the correct location.

Playground automatically updated the path for you, but at one point path rewriting will be removed. Please
update your code to use an absolute path instead:

Instead of:  require_once 'wordpress/wp-load.php';
Use:         require_once '/wordpress/wp-load.php';

This will ensure your code works reliably regardless of the current working directory.
		`.trim()
  ), o = o.replace(
    "'wordpress/wp-load.php'",
    "'/wordpress/wp-load.php'"
  ), o = o.replace(
    '"wordpress/wp-load.php"',
    '"/wordpress/wp-load.php"'
  )), await e.run({ code: o });
}, Ks = async (e, { options: t }) => await e.run(t), Mr = async (e, { path: t }) => {
  t.startsWith("/") || (ae.error(
    `
The rm() step in your Blueprint refers to a relative path.

Playground recently changed the working directory from '/' to '/wordpress' to better mimic 
how real web servers work. This means relative paths that used to work may no longer 
point to the correct location.

Playground automatically updated the path for you, but at one point path rewriting will be removed. Please
update your code to use an absolute path instead:

Instead of:  rm({ path: 'wordpress/wp-load.php' });
Use:         rm({ path: '/wordpress/wp-load.php' });

This will ensure your code works reliably regardless of the current working directory.
		`.trim()
  ), t = `/${t}`), await e.unlink(t);
}, ei = `<?php

/**
 * Naively splits an SQL string into a sequence of queries. It
 * streams the data so you can process very large chunks of SQL
 * without running out of memory.
 * 
 * This class is **naive** because it doesn't understand what a
 * valid query is. The lexer does not provide a way to distinguish
 * between a syntax error and an incomplete input yet. Lacking this
 * information, we assume that no SQL query is larger than 2MB and,
 * failing to extract a query from a 2MB buffer, we fail. This heuristic
 * is often sufficient, but may fail in pathological cases.
 * 
 * Usage:
 * 
 *     $stream = new WP_MySQL_Naive_Query_Stream();
 *     $stream->append_sql( 'SELECT id FROM users; SELECT * FROM posts;' );
 *     while ( $stream->next_query() ) {
 *         $sql_string = $stream->get_query();
 *         // Process the query.
 *     }
 *     $stream->append_sql( 'CREATE TABLE users (id INT, name VARCHAR(255));' );
 *     while ( $stream->next_query() ) {
 *         $sql_string = $stream->get_query();
 *         // Process the query.
 *     }
 *     $stream->mark_input_complete();
 *     $stream->next_query(); // returns false
 */
class WP_MySQL_Naive_Query_Stream {

	private $sql_buffer = '';
	private $input_complete = false;
	private $state = true;
	private $last_query = false;

	const STATE_QUERY = 'valid';
	const STATE_SYNTAX_ERROR = 'syntax_error';
	const STATE_PAUSED_ON_INCOMPLETE_INPUT = 'paused_on_incomplete_input';
	const STATE_FINISHED = 'finished';

	/**
	 * The maximum size of the buffer to store the SQL input. We don't
	 * have enough information from the lexer to distinguish between
	 * an incomplete input and a syntax error so we use a heuristic –
	 * if we've accumulated more than this amount of SQL input, we assume
	 * it's a syntax error. That's why this class is called a "naive" query
	 * stream.
	 */
	const MAX_SQL_BUFFER_SIZE = 1024 * 1024 * 15;

	public function __construct() {}

	public function append_sql( string $sql ) {
		if($this->input_complete) {
			return false;
		}
		$this->sql_buffer .= $sql;
		$this->state = self::STATE_QUERY;
		return true;
	}

	public function is_paused_on_incomplete_input(): bool {
		return $this->state === self::STATE_PAUSED_ON_INCOMPLETE_INPUT;
	}

	public function mark_input_complete() {
		$this->input_complete = true;
	}

	public function next_query() {
		$this->last_query = false;
		if($this->state === self::STATE_PAUSED_ON_INCOMPLETE_INPUT) {
			return false;
		}

		$result = $this->do_next_query();
		if(!$result && strlen($this->sql_buffer) > self::MAX_SQL_BUFFER_SIZE) {
			$this->state = self::STATE_SYNTAX_ERROR;
			return false;
		}
		return $result;
	}

	private function do_next_query() {
		$query = [];
		$lexer = new WP_MySQL_Lexer( $this->sql_buffer );
		while ( $lexer->next_token() ) {
			$token = $lexer->get_token();
			$query[] = $token;
			if ( $token->id === WP_MySQL_Lexer::SEMICOLON_SYMBOL ) {
				// Got a complete query!
				break;
			}
		}

		// @TODO: expose this method from the lexer
		// if($lexer->get_state() === WP_MySQL_Lexer::STATE_SYNTAX_ERROR) {
		// 	return false;
		// }

		if(!count($query)) {
			if ( $this->input_complete ) {
				$this->state = self::STATE_FINISHED;
			} else {
				$this->state = self::STATE_PAUSED_ON_INCOMPLETE_INPUT;
			}
			return false;
		}

		// The last token either needs to end with a semicolon, or be the
		// last token in the input.
		$last_token = $query[count($query) - 1];
		if ( 
			$last_token->id !== WP_MySQL_Lexer::SEMICOLON_SYMBOL &&
			! $this->input_complete
		) {
			$this->state = self::STATE_PAUSED_ON_INCOMPLETE_INPUT;
			return false;
		}

		// See if the query has any meaningful tokens. We don't want to return
		// to give the caller a comment disguised as a query.
		$has_meaningful_tokens = false;
		foreach($query as $token) {
			if ( 
				$token->id !== WP_MySQL_Lexer::WHITESPACE && 
				$token->id !== WP_MySQL_Lexer::COMMENT &&
				$token->id !== WP_MySQL_Lexer::MYSQL_COMMENT_START &&
				$token->id !== WP_MySQL_Lexer::MYSQL_COMMENT_END &&
				$token->id !== WP_MySQL_Lexer::EOF
			) {
				$has_meaningful_tokens = true;
				break;
			}
		}
		if(!$has_meaningful_tokens) {
			if ( $this->input_complete ) {
				$this->state = self::STATE_FINISHED;
			} else {
				$this->state = self::STATE_PAUSED_ON_INCOMPLETE_INPUT;
			}
			return false;
		}

		// Remove the query from the input buffer and return it.
		$last_byte = $last_token->start + $last_token->length;
		$query = substr($this->sql_buffer, 0, $last_byte);
		$this->sql_buffer = substr($this->sql_buffer, $last_byte);
		$this->last_query = $query;
		$this->state = self::STATE_QUERY;
		return true;
	}

	public function get_query() {
		return $this->last_query;
	}

	public function get_state() {
		return $this->state;
	}

}`, ri = async (e, { sql: t }, o) => {
  o == null || o.tracker.setCaption("Executing SQL Queries");
  const n = `/tmp/${Qe()}.sql`, l = `/tmp/${Qe()}.php`;
  await e.writeFile(
    n,
    new Uint8Array(await t.arrayBuffer())
  ), await e.writeFile(
    l,
    new TextEncoder().encode(ei)
  );
  const s = await e.documentRoot, r = Jr({ docroot: s, sqlFilename: n, streamClassFilename: l }), u = await e.run({
    code: `<?php
		define('WP_SQLITE_AST_DRIVER', true);
		require_once ${r.docroot} . '/wp-load.php';

		// Load WP_MySQL_Naive_Query_Stream from the bundled file
		require_once ${r.streamClassFilename};

		global $wpdb;

		do_action('run_sql_step');

		$stream = new WP_MySQL_Naive_Query_Stream();

		// Open the SQL file for streaming
		$handle = fopen(${r.sqlFilename}, 'r');
		if (!$handle) {
			throw new Exception('Failed to open SQL file');
		}

		// Read and process the file in 8KB chunks
		$chunk_size = 8192;
		while (!feof($handle)) {
			$chunk = fread($handle, $chunk_size);
			if ($chunk === false) {
				break;
			}

			$stream->append_sql($chunk);

			// Process any complete queries in the stream
			while ($stream->next_query()) {
				$query = $stream->get_query();
				$wpdb->query($query);
			}
		}

		fclose($handle);

		// Mark input as complete and process any remaining queries
		$stream->mark_input_complete();
		while ($stream->next_query()) {
			$query = $stream->get_query();
			$wpdb->query($query);
		}
	`
  });
  return await Mr(e, { path: n }), await Mr(e, { path: l }), u;
}, ti = async (e, { request: t }) => {
  ae.warn(
    'Deprecated: The Blueprint step "request" is deprecated and will be removed in a future release.'
  );
  const o = await e.request(t);
  if (o.httpStatusCode > 399 || o.httpStatusCode < 200)
    throw ae.warn("WordPress response was", { response: o }), new Error(
      `Request failed with status ${o.httpStatusCode}`
    );
  return o;
}, Kr = async (e, { consts: t, method: o = "define-before-run" }) => {
  switch (o) {
    case "define-before-run":
      await si(e, t);
      break;
    case "rewrite-wp-config": {
      const n = await e.documentRoot, l = G(n, "/wp-config.php");
      await Os(e, l, t);
      break;
    }
    default:
      throw new Error(`Invalid method: ${o}`);
  }
};
async function si(e, t) {
  for (const o in t)
    await e.defineConstant(o, t[o]);
}
const qt = async (e, { options: t }) => {
  const o = await e.documentRoot;
  await e.run({
    code: `<?php
		include ${ce(o)} . '/wp-load.php';
		$site_options = ${ce(t)};
		$flush_rewrite_rules = (
			is_array($site_options) &&
			array_key_exists('permalink_structure', $site_options)
		) || (
			is_object($site_options) &&
			property_exists($site_options, 'permalink_structure')
		);
		foreach($site_options as $name => $value) {
			update_option($name, $value);
		}
		if ($flush_rewrite_rules) {
			flush_rewrite_rules(false);
		}
		echo "Success";
		`
  });
}, ii = async (e, { meta: t, userId: o }) => {
  const n = await e.documentRoot;
  await e.run({
    code: `<?php
		include ${ce(n)} . '/wp-load.php';
		$meta = ${ce(t)};
		foreach($meta as $name => $value) {
			update_user_meta(${ce(o)}, $name, $value);
		}
		`
  });
}, Tr = "/tmp/wp-cli.phar", Lt = {
  resource: "url",
  /**
   * Use compression for downloading the wp-cli.phar file.
   * The official release, hosted at raw.githubusercontent.com, is ~7MB
   * and the transfer is uncompressed. playground.wordpress.net supports
   * transfer compression and only transmits ~1.4MB.
   *
   * @TODO: minify the wp-cli.phar file. It can be as small as 1MB when all the
   *        whitespaces and are removed, and even 500KB when libraries
   *        like the JavaScript parser or Composer are removed.
   */
  url: "https://playground.wordpress.net/wp-cli.phar"
}, Fr = "This WP-CLI command tried to read from STDIN, but the wp-cli Blueprint step does not support interactive input. Provide all required arguments.", mt = "/tmp/playground-wp-cli-overrides.php", oi = `<?php
if ( ! class_exists( 'WP_CLI' ) ) {
	return;
}

WP_CLI::add_command(
	'db query',
	function ( $args, $assoc_args ) {
		global $wpdb;

		$sql = isset( $args[0] ) ? trim( $args[0] ) : '';
		if ( '' === $sql ) {
			WP_CLI::error(
				'Pass the SQL query as an argument. Reading it from STDIN ' .
				'is not supported in Playground.'
			);
		}

		$suppressed = $wpdb->suppress_errors( true );
		$rows       = $wpdb->get_results( $sql, ARRAY_A );
		$wpdb->suppress_errors( $suppressed );
		if ( '' !== $wpdb->last_error ) {
			// The SQLite driver reports errors as an HTML debug dump. Surface
			// only the underlying database error message.
			$error = $wpdb->last_error;
			if ( preg_match( '/class="error_message"[^>]*>(.*?)<\\/div>/s', $error, $m ) ) {
				$error = $m[1];
			}
			WP_CLI::error( trim( wp_strip_all_tags( $error ) ) );
		}

		if ( ! empty( $rows ) ) {
			WP_CLI\\Utils\\format_items( 'table', $rows, array_keys( $rows[0] ) );
		} elseif ( ! preg_match( '/^(SELECT|SHOW|DESCRIBE|DESC|EXPLAIN|PRAGMA)\\b/i', $sql ) ) {
			WP_CLI::success(
				sprintf( 'Query OK, %d rows affected.', $wpdb->rows_affected )
			);
		}
	},
	array(
		'shortdesc' => 'Executes a query against the database.',
		'synopsis'  => array(
			array(
				'type'     => 'positional',
				'name'     => 'sql',
				'optional' => false,
			),
		),
		'when'      => 'after_wp_load',
	)
);
`, et = async (e, t = Tr) => {
  if (!await e.fileExists(t))
    throw new Error(`wp-cli.phar not found at ${t}.
			You can enable wp-cli support by adding "wp-cli" to the list of extra libraries in your blueprint as follows:
			{
				"extraLibraries": [ "wp-cli" ]
			}
			Read more about it in the documentation.
			https://wordpress.github.io/wordpress-playground/blueprints/data-format#extra-libraries`);
}, Nt = async (e, { command: t, wpCliPath: o = Tr }) => {
  await et(e, o);
  let n;
  if (typeof t == "string" ? (t = t.trim(), n = ni(t)) : n = t, n.shift() !== "wp")
    throw new Error('The first argument must be "wp".');
  let s = !1;
  const r = n.map((h) => h.startsWith("wordpress/") ? (s = !0, `/${h}`) : h);
  s && ae.error(
    `
The wp-cli step in your Blueprint refers to a relative path.

Playground recently changed the working directory from '/' to '/wordpress' to better mimic 
how real web servers work. This means relative paths that used to work may no longer 
point to the correct location.

Playground automatically updated the path for you, but at one point path rewriting will be removed. Please
update your code to use an absolute path instead:

Instead of:

        {
            "step": "wp-cli",
            "command": "wp media import wordpress/wp-content/Select-storage-method.png --post_id=4 --title='Select your storage method' --featured_image"
        }

Use:

        {
            "step": "wp-cli",
            "command": "wp media import /wordpress/wp-content/Select-storage-method.png --post_id=4 --title='Select your storage method' --featured_image"
        }

This will ensure your code works reliably regardless of the current working directory.
        `.trim()
  );
  const u = await e.documentRoot;
  await e.writeFile("/tmp/stdout", ""), await e.writeFile("/tmp/stderr", ""), await e.writeFile(mt, oi), await e.writeFile(
    G(u, "run-cli.php"),
    `<?php
		// Set up the environment to emulate a shell script
		// call.

		// Set SHELL_PIPE to 0 to ensure WP-CLI formats
		// the output as ASCII tables.
		// @see https://github.com/wp-cli/wp-cli/issues/1102
		putenv( 'SHELL_PIPE=0' );

		// Set the argv global.
		$GLOBALS['argv'] = array_merge([
		  "/tmp/wp-cli.phar",
		  "--path=${u}",
		  "--require=${mt}"
		], ${ce(r)});

		// Fail before a command can treat missing interactive input as an empty
		// value. The Blueprint step has no way to provide STDIN.
		class Playground_No_Stdin_Stream {
			public $context;

			public function stream_open($path, $mode, $options, &$opened_path) {
				return true;
			}

			public function stream_eof() {
				throw new RuntimeException(
					${ce(Fr)}
				);
			}

			public function stream_read($count) {
				return $this->stream_eof();
			}

			public function stream_stat() {
				return [];
			}
		}

		$playground_no_stdin_scheme =
			'playground-no-stdin-' . str_replace('.', '-', uniqid('', true));
		if (
			!stream_wrapper_register(
				$playground_no_stdin_scheme,
				Playground_No_Stdin_Stream::class
			)
		) {
			throw new RuntimeException(${ce(Fr)});
		}
		$playground_no_stdin = fopen(
			$playground_no_stdin_scheme . '://input',
			'rb'
		);
		if (!is_resource($playground_no_stdin)) {
			throw new RuntimeException(${ce(Fr)});
		}
		define('STDIN', $playground_no_stdin);

		// Provide stdout and stderr streams outside of the CLI SAPI.
		define('STDOUT', fopen('php://stdout', 'wb'));
		define('STDERR', fopen('php://stderr', 'wb'));

		require( ${ce(o)} );
		`
  );
  const f = await e.run({
    scriptPath: G(u, "run-cli.php")
  });
  if (f.exitCode !== 0)
    throw new Error(f.errors);
  return f;
};
function ni(e) {
  let n = 0, l = "";
  const s = [];
  let r = "";
  for (let u = 0; u < e.length; u++) {
    const f = e[u];
    n === 0 ? f === '"' || f === "'" ? (n = 1, l = f) : f.match(/\s/) ? (r && s.push(r), r = "") : r += f : n === 1 && (f === "\\" ? (u++, r += e[u]) : f === l ? (n = 0, l = "") : r += f);
  }
  return r && s.push(r), s;
}
const ai = async (e, { wpCliPath: t }) => {
  await et(e, t), await Kr(e, {
    consts: {
      WP_ALLOW_MULTISITE: 1
    }
  });
  const o = new URL(await e.absoluteUrl);
  if (o.port !== "") {
    let h = `The current host is ${o.host}, but WordPress multisites do not support custom ports.`;
    throw o.hostname === "localhost" && (h += " For development, you can set up a playground.test domain using the instructions at https://wordpress.github.io/wordpress-playground/contributing/code."), new Error(h);
  }
  const n = o.pathname.replace(/\/$/, "") + "/", l = `${o.protocol}//${o.hostname}${n}`;
  await qt(e, {
    options: {
      siteurl: l,
      home: l
    }
  }), await Nt(e, {
    command: `wp core multisite-convert --base="${n}"`
  });
  const r = `${await e.documentRoot}/wp-config.php`, u = await e.readFileAsText(r);
  let f = u;
  u.includes("$_SERVER['HTTP_HOST']") || (f = u.replace(
    /^<\?php\s*/i,
    `<?php
$_SERVER['HTTP_HOST'] = ${ce(o.hostname)};
`
  )), await e.writeFile(r, f);
}, pi = async (e, { fromPath: t, toPath: o }) => {
  (!t.startsWith("/") || !o.startsWith("/")) && ae.error(
    `
The cp() step in your Blueprint refers to a relative path.

Playground recently changed the working directory from '/' to '/wordpress' to better mimic 
how real web servers work. This means relative paths that used to work may no longer 
point to the correct location.

Playground automatically updated the path for you, but at one point path rewriting will be removed. Please
update your code to use an absolute path instead:

Instead of:  cp({ fromPath: 'wordpress/wp-load.php', toPath: 'wordpress/wp-load.php' });
Use:         cp({ fromPath: '/wordpress/wp-load.php', toPath: '/wordpress/wp-load.php' });

This will ensure your code works reliably regardless of the current working directory.
		`.trim()
  ), t.startsWith("/") || (t = `/${t}`), o.startsWith("/") || (o = `/${o}`), await e.writeFile(
    o,
    await e.readFileAsBuffer(t)
  );
}, li = async (e, { fromPath: t, toPath: o }) => {
  (!t.startsWith("/") || !o.startsWith("/")) && ae.error(
    `
The mv() step in your Blueprint refers to a relative path.

Playground recently changed the working directory from '/' to '/wordpress' to better mimic 
how real web servers work. This means relative paths that used to work may no longer 
point to the correct location.

Playground automatically updated the path for you, but at one point path rewriting will be removed. Please
update your code to use an absolute path instead:

Instead of:  mv({ fromPath: 'wordpress/wp-load.php', toPath: 'wordpress/wp-load.php' });
Use:         mv({ fromPath: '/wordpress/wp-load.php', toPath: '/wordpress/wp-load.php' });

This will ensure your code works reliably regardless of the current working directory.
		`.trim()
  ), t.startsWith("/") || (t = `/${t}`), o.startsWith("/") || (o = `/${o}`), await e.mv(t, o);
}, ui = async (e, { path: t }) => {
  t.startsWith("/") || ae.error(
    `
The mkdir() step in your Blueprint refers to a relative path.

Playground recently changed the working directory from '/' to '/wordpress' to better mimic 
how real web servers work. This means relative paths that used to work may no longer 
point to the correct location.

Playground automatically updated the path for you, but at one point path rewriting will be removed. Please
update your code to use an absolute path instead:

Instead of:  mkdir({ path: 'wordpress/my-new-folder' });
Use:         mkdir({ path: '/wordpress/my-new-folder' });

This will ensure your code works reliably regardless of the current working directory.
		`.trim()
  ), await e.mkdir(t);
}, fi = async (e, { path: t }) => {
  t.startsWith("/") || (ae.error(
    `
The rmdir() step in your Blueprint refers to a relative path.

Playground recently changed the working directory from '/' to '/wordpress' to better mimic 
how real web servers work. This means relative paths that used to work may no longer 
point to the correct location.

Playground automatically updated the path for you, but at one point path rewriting will be removed. Please
update your code to use an absolute path instead:

Instead of:  rmdir({ path: 'wordpress/wp-load.php' });
Use:         rmdir({ path: '/wordpress/wp-load.php' });

This will ensure your code works reliably regardless of the current working directory.
		`.trim()
  ), t = `/${t}`), await e.rmdir(t);
}, rt = async (e, { path: t, data: o }) => {
  o instanceof File && (o = new Uint8Array(await o.arrayBuffer())), t.startsWith("/") || (ae.error(
    `
The writeFile() step in your Blueprint refers to a relative path.

Playground recently changed the working directory from '/' to '/wordpress' to better mimic 
how real web servers work. This means relative paths that used to work may no longer 
point to the correct location.

Playground automatically updated the path for you, but at one point path rewriting will be removed. Please
update your code to use an absolute path instead:

Instead of:  writeFile({ path: 'wordpress/wp-load.php', data: '<?php echo "Hello World!"; ?>' });
Use:         writeFile({ path: '/wordpress/wp-load.php', data: '<?php echo "Hello World!"; ?>' });

This will ensure your code works reliably regardless of the current working directory.
		`.trim()
  ), t = `/${t}`), t.startsWith("/wordpress/wp-content/mu-plugins") && !await e.fileExists("/wordpress/wp-content/mu-plugins") && await e.mkdir("/wordpress/wp-content/mu-plugins"), await e.writeFile(t, o);
}, ci = async (e, { writeToPath: t, filesTree: o }) => {
  t.startsWith("/") || (ae.error(
    `
The writeFiles() step in your Blueprint refers to a relative path.

Playground recently changed the working directory from '/' to '/wordpress' to better mimic 
how real web servers work. This means relative paths that used to work may no longer
point to the correct location.

Playground automatically updated the path for you, but at one point path rewriting will be removed. Please
update your code to use an absolute path instead:

Instead of:  writeFiles({ writeToPath: 'wordpress/wp-content/plugins/my-plugin', filesTree: { name: 'style.css': 'a { color: red; }' });
Use:         writeFiles({ writeToPath: '/wordpress/wp-content/plugins/my-plugin', filesTree: { name: 'style.css': 'a { color: red; }' });

This will ensure your code works reliably regardless of the current working directory.
		`.trim()
  ), t = `/${t}`), await Zr(e, t, o.files);
}, xt = async (e, { siteUrl: t }) => {
  await Kr(e, {
    consts: {
      WP_HOME: t,
      WP_SITEURL: t
    }
  });
}, di = async (e, {
  file: t,
  fetchAttachments: o = !0,
  rewriteUrls: n = !0,
  urlMapping: l = {},
  importComments: s = !0,
  defaultAuthorUsername: r = "admin",
  authorsMode: u = "default-author",
  authorsMap: f = {},
  importUsers: h = !1
}, _) => {
  const y = r.trim() || "admin";
  await mi(e, t, _, {
    fetchAttachments: o,
    rewriteUrls: n,
    urlMapping: l,
    importComments: s,
    fallbackAuthorUsername: y,
    authorsMode: u,
    authorsMap: f,
    importUsers: h
  });
};
async function mi(e, t, o, n) {
  var l;
  (l = o == null ? void 0 : o.tracker) == null || l.setCaption("Importing content"), await rt(e, {
    path: "/tmp/import.wxr",
    data: t
  }), await e.run({
    $_SERVER: {
      /**
       * get_site_url() infers the protocol from $_SERVER['HTTPS'] instead of
       * using the stored siteurl option. The importer relies on that behavior
       * when rewriting links in the WXR payload, so we populate the flag here
       * just as the web request layer would.
       */
      HTTPS: (await e.absoluteUrl).startsWith("https://") ? "on" : ""
    },
    code: `<?php
	define('WP_LOAD_IMPORTERS', true);
	require 'wp-load.php';
	require 'wp-admin/includes/admin.php';

	/**
	 * Disable all kses filters to prevent content sanitization during import.
	 * It messes up Playground URL scheme by mangling transforming code such as:
	 *
	 *     <a href="/scope:kind-quiet-lake/index.php">Test</a>
	 *
	 * into:
	 *
	 *     <a href="kind-quiet-lake/index.php">Test</a>
	 */
	kses_remove_filters();

	// The WordPress importer assigns unmapped imported authors to the current
	// user, so set it to the requested fallback author before importing.
	$fallback_author_username = getenv('FALLBACK_AUTHOR_USERNAME');
	$fallback_author          = get_user_by('login', $fallback_author_username);
	if (!$fallback_author) {
		throw new Exception(
			sprintf('Could not find fallback WXR import author "%s".', $fallback_author_username)
		);
	}
	wp_set_current_user( $fallback_author->ID );

	$wp_import                  = new WP_Import();
	$import_data                = $wp_import->parse( getenv('IMPORT_FILE') );
	$authors_map                = json_decode(getenv('AUTHORS_MAP') ?: '{}', true);
	if (!is_array($authors_map)) {
		throw new Exception('Invalid WXR authors map payload.');
	}

	// Prepare the data to be used in process_author_mapping();
	$wp_import->get_authors_from_import( $import_data );
	$author_mapping_form = blueprint_prepare_wxr_author_mapping(
		$wp_import->authors,
		getenv('AUTHORS_MODE') ?: 'default-author',
		$authors_map,
		getenv('IMPORT_USERS') === 'true',
		(int) $fallback_author->ID
	);

	$url_mapping_payload = getenv('URL_MAPPING') ?: '{}';
	$url_mapping         = json_decode($url_mapping_payload, true);
	if (!is_array($url_mapping)) {
		throw new Exception(
			sprintf(
				'Invalid WXR URL mapping payload (%d bytes): %s.',
				strlen($url_mapping_payload),
				json_last_error_msg()
			)
		);
	}
	if (!empty($url_mapping) && getenv('REWRITE_URLS') === 'true') {
		add_filter('wp_import_post_data_raw', function($post) use ($url_mapping) {
			return blueprint_apply_wxr_url_mapping($post, $url_mapping);
		});
	}

	if (getenv('IMPORT_COMMENTS') === 'false') {
		add_filter('wp_import_post_comments', '__return_empty_array');
	}

	// We no longer need the original data, so unset to avoid using excess
	// memory.
	unset( $import_data );

	// Drive the import
	$wp_import->fetch_attachments = getenv('FETCH_ATTACHMENTS') === 'true';

	$_GET  = array(
		'import' => 'wordpress',
		'step'   => 2,
	);
	$_POST = array(
		'imported_authors'  => $author_mapping_form['imported_authors'],
		'user_map'          => $author_mapping_form['user_map'],
		'user_new'          => $author_mapping_form['user_new'],
		'fetch_attachments' => $wp_import->fetch_attachments,
	);

	$GLOBALS['wpcli_import_current_file'] = basename( $file );
	$wp_import->import( getenv('IMPORT_FILE'), [
		'rewrite_urls' => getenv('REWRITE_URLS') === 'true',
	] );

	/**
	 * Builds the importer form payload for WXR author assignment.
	 */
	function blueprint_prepare_wxr_author_mapping(
		array $authors,
		string $authors_mode,
		array $authors_map,
		bool $import_users,
		int $fallback_author_id
	): array {
		$imported_authors = array();
		$user_map         = array();
		$user_new         = array();

		foreach ($authors as $index => $author) {
			$remote_username = $author['author_login'] ?? '';
			if (!is_string($remote_username) || $remote_username === '') {
				continue;
			}

			$imported_authors[$index] = $remote_username;
			if (array_key_exists($remote_username, $authors_map)) {
				$user_map[$index] = blueprint_wxr_author_id_for_username(
					$authors_map[$remote_username],
					$remote_username
				);
				continue;
			}

			if ($authors_mode === 'map') {
				throw new Exception(
					sprintf('Missing local user mapping for WXR author "%s".', $remote_username)
				);
			}

			if ($authors_mode === 'create' && $import_users) {
				$user_new[$index] = $remote_username;
				continue;
			}

			$user_map[$index] = $fallback_author_id;
		}

		return array(
			'imported_authors' => $imported_authors,
			'user_map'         => $user_map,
			'user_new'         => $user_new,
		);
	}

	/**
	 * Finds the local user ID for an explicit WXR author map entry.
	 */
	function blueprint_wxr_author_id_for_username(string $local_username, string $remote_username): int {
		if ($local_username === '') {
			throw new Exception(
				sprintf('Invalid local user mapping for WXR author "%s".', $remote_username)
			);
		}

		$local_user = get_user_by('login', $local_username);
		if (!$local_user) {
			throw new Exception(
				sprintf(
					'Could not find local user "%s" mapped from WXR author "%s".',
					$local_username,
					$remote_username
				)
			);
		}
		return (int) $local_user->ID;
	}

	/**
	 * Applies explicit Blueprint URL replacements to parsed WXR data.
	 */
	function blueprint_apply_wxr_url_mapping($value, array $url_mapping) {
		if (is_string($value)) {
			return strtr($value, $url_mapping);
		}
		if (is_array($value)) {
			foreach ($value as $key => $item) {
				$value[$key] = blueprint_apply_wxr_url_mapping($item, $url_mapping);
			}
		}
		return $value;
	}
	`,
    env: {
      IMPORT_FILE: "/tmp/import.wxr",
      FETCH_ATTACHMENTS: n.fetchAttachments ? "true" : "false",
      REWRITE_URLS: n.rewriteUrls ? "true" : "false",
      URL_MAPPING: JSON.stringify(n.urlMapping),
      IMPORT_COMMENTS: n.importComments ? "true" : "false",
      FALLBACK_AUTHOR_USERNAME: n.fallbackAuthorUsername,
      AUTHORS_MODE: n.authorsMode,
      AUTHORS_MAP: JSON.stringify(n.authorsMap),
      IMPORT_USERS: n.importUsers ? "true" : "false"
    }
  });
}
const Ft = async (e, { themeSlug: t = "" }, o) => {
  var l;
  (l = o == null ? void 0 : o.tracker) == null || l.setCaption("Importing theme starter content");
  const n = await e.documentRoot;
  await e.run({
    code: `<?php

		/**
		 * Ensure that the customizer loads as an admin user.
		 *
		 * For compatibility with themes, this MUST be run prior to theme inclusion, which is why this is a plugins_loaded filter instead
		 * of running _wp_customize_include() manually after load.
		 */
		function importThemeStarterContent_plugins_loaded() {
			// Set as the admin user, this ensures we can customize the site.
			wp_set_current_user(
				get_users( [ 'role' => 'Administrator' ] )[0]
			);

			// Force the site to be fresh, although it should already be.
			add_filter( 'pre_option_fresh_site', '__return_true' );

			/*
			 * Simulate this request as the customizer loading with the current theme in preview mode.
			 *
			 * See _wp_customize_include()
			 */
			$_REQUEST['wp_customize']    = 'on';
			$_REQUEST['customize_theme'] = ${ce(t)} ?: get_stylesheet();

			/*
			 * Claim this is a ajax request saving settings, to avoid the preview filters being applied.
			 */
			$_REQUEST['action'] = 'customize_save';
			add_filter( 'wp_doing_ajax', '__return_true' );

			$_GET = $_REQUEST;
		}
		playground_add_filter( 'plugins_loaded', 'importThemeStarterContent_plugins_loaded', 0 );

		require ${ce(n)} . '/wp-load.php';

		// Return early if there's no starter content.
		if ( ! get_theme_starter_content() ) {
			return;
		}

		// Import the Starter Content.
		$wp_customize->import_theme_starter_content();

		// Publish the changeset, which publishes the starter content.
		wp_publish_post( $wp_customize->changeset_post_id() );
		`
  });
}, yi = [
  "mu-plugins/sqlite-database-integration",
  "mu-plugins/playground-includes",
  "mu-plugins/0-playground.php",
  "mu-plugins/0-sqlite.php"
];
async function Vr(e, t) {
  const o = [...yi], n = G(t, "db.php");
  return await e.fileExists(n) && !await e.isDir(n) && (await e.readFileAsText(n)).includes(
    ks
  ) && o.push("db.php"), o;
}
const hi = [
  "plugins/akismet",
  "plugins/hello.php",
  "plugins/wordpress-importer",
  "themes/twentytwenty",
  "themes/twentytwentyone",
  "themes/twentytwentytwo",
  "themes/twentytwentythree",
  "themes/twentytwentyfour",
  "themes/twentytwentyfive",
  "themes/twentytwentysix"
], gi = async (e, { wordPressFilesZip: t, pathInZip: o = "" }, n) => {
  const l = await e.documentRoot;
  n == null || n.tracker.setCaption("Unpacking archive");
  const s = G(
    "/tmp",
    `import-wordpress-files-${Qe()}`
  );
  let r = !1, u = null;
  try {
    await e.mkdir(s);
    let _;
    n && (_ = ({
      filesProcessed: j,
      totalFiles: W,
      uncompressedBytesProcessed: X,
      totalUncompressedBytes: E
    }) => {
      n.tracker.setCaption(
        `Extracting ${j}/${W}`
      );
      let N = j / Math.max(W, 1);
      E > 0 && (N = X / E), n.tracker.set(N * 30);
    }), await Qr(
      e,
      t,
      s,
      !0,
      _
    );
    let y = G(s, o);
    y = await vi(e, y) || y, n == null || n.tracker.setCaption("Installing WordPress files"), n == null || n.tracker.set(30);
    const P = G(y, "playground-export.json");
    let k = null;
    if (await e.fileExists(P))
      try {
        const j = await e.readFileAsText(P), W = JSON.parse(j);
        typeof W.siteUrl == "string" && (u = W.siteUrl), typeof W.formatVersion == "number" && (k = W.formatVersion), await e.unlink(P);
      } catch {
      }
    const q = G(y, "wp-content");
    if (await e.fileExists(q)) {
      const j = G(l, "wp-content"), W = await Vr(
        e,
        q
      ), X = await Vr(
        e,
        j
      );
      for (const E of W)
        await Cr(
          e,
          G(q, E)
        );
      for (const E of X) {
        const N = G(
          q,
          E
        ), J = G(
          j,
          E
        );
        !await e.fileExists(N) && await e.fileExists(J) && (await e.mkdir(Pr(N)), await e.cp(
          J,
          N
        ));
      }
      if (k === null || k < 2) {
        for (const J of hi) {
          const K = G(
            q,
            J
          ), Q = G(j, J);
          !await e.fileExists(K) && await e.fileExists(Q) && (await e.mkdir(Pr(K)), await e.cp(Q, K));
        }
        const E = G(
          q,
          "database"
        ), N = G(j, "database");
        !await e.fileExists(E) && await e.fileExists(N) && await e.cp(N, E);
      }
    }
    const m = await e.listFiles(y);
    r = m.length > 0;
    for (const j of m)
      await Cr(e, G(l, j)), await e.mv(
        G(y, j),
        G(l, j)
      );
    r = !1;
  } finally {
    r ? ae.warn(
      `WordPress file import failed while replacing live files. The remaining staged files were preserved for recovery at ${s}.`
    ) : await Cr(e, s);
  }
  n == null || n.tracker.setCaption("Updating WordPress configuration"), n == null || n.tracker.set(60), await Es(e, l);
  const f = await e.absoluteUrl;
  u || (u = await wi(e, l)), await xt(e, {
    siteUrl: f
  }), n == null || n.tracker.setCaption("Upgrading the WordPress database"), n == null || n.tracker.set(75);
  const h = ce(
    G(l, "wp-admin", "upgrade.php")
  );
  await e.run({
    code: `<?php
            $_GET['step'] = 'upgrade_db';
            require ${h};
            `
  }), u && u !== f && (n == null || n.tracker.setCaption("Updating site URLs"), n == null || n.tracker.set(90), await _i(e, l, u, f)), n == null || n.tracker.setCaption("WordPress files imported"), n == null || n.tracker.finish();
};
function yt(e) {
  const t = e.match(/\/scope:[^/]+\/?/);
  return t ? t[0].replace(/\/?$/, "/") : null;
}
async function _i(e, t, o, n) {
  const l = yt(o), s = yt(n);
  !l || !s || l !== s && await e.run({
    code: `<?php
		require_once getenv('DOCUMENT_ROOT') . '/wp-load.php';
		global $wpdb;

		$old_scope = getenv('OLD_SCOPE');
		$new_scope = getenv('NEW_SCOPE');

		// Update URLs in posts content, excerpts, and GUIDs
		$wpdb->query($wpdb->prepare(
			"UPDATE {$wpdb->posts} SET post_content = REPLACE(post_content, %s, %s)",
			$old_scope, $new_scope
		));
		$wpdb->query($wpdb->prepare(
			"UPDATE {$wpdb->posts} SET post_excerpt = REPLACE(post_excerpt, %s, %s)",
			$old_scope, $new_scope
		));
		$wpdb->query($wpdb->prepare(
			"UPDATE {$wpdb->posts} SET guid = REPLACE(guid, %s, %s)",
			$old_scope, $new_scope
		));

		// Update URLs in post meta
		$wpdb->query($wpdb->prepare(
			"UPDATE {$wpdb->postmeta} SET meta_value = REPLACE(meta_value, %s, %s) WHERE meta_value LIKE %s",
			$old_scope, $new_scope, '%' . $wpdb->esc_like($old_scope) . '%'
		));

		// Update URLs in options (handles both regular and serialized data)
		$wpdb->query($wpdb->prepare(
			"UPDATE {$wpdb->options} SET option_value = REPLACE(option_value, %s, %s) WHERE option_value LIKE %s",
			$old_scope, $new_scope, '%' . $wpdb->esc_like($old_scope) . '%'
		));

		// Update URLs in user meta
		$wpdb->query($wpdb->prepare(
			"UPDATE {$wpdb->usermeta} SET meta_value = REPLACE(meta_value, %s, %s) WHERE meta_value LIKE %s",
			$old_scope, $new_scope, '%' . $wpdb->esc_like($old_scope) . '%'
		));

		// Update URLs in term meta
		$wpdb->query($wpdb->prepare(
			"UPDATE {$wpdb->termmeta} SET meta_value = REPLACE(meta_value, %s, %s) WHERE meta_value LIKE %s",
			$old_scope, $new_scope, '%' . $wpdb->esc_like($old_scope) . '%'
		));

		// Update URLs in comments
		$wpdb->query($wpdb->prepare(
			"UPDATE {$wpdb->comments} SET comment_content = REPLACE(comment_content, %s, %s) WHERE comment_content LIKE %s",
			$old_scope, $new_scope, '%' . $wpdb->esc_like($old_scope) . '%'
		));
		$wpdb->query($wpdb->prepare(
			"UPDATE {$wpdb->comments} SET comment_author_url = REPLACE(comment_author_url, %s, %s) WHERE comment_author_url LIKE %s",
			$old_scope, $new_scope, '%' . $wpdb->esc_like($old_scope) . '%'
		));
		`,
    env: {
      DOCUMENT_ROOT: t,
      OLD_SCOPE: l,
      NEW_SCOPE: s
    }
  });
}
async function wi(e, t) {
  const o = Jr({ documentRoot: t });
  return (await e.run({
    code: `<?php
		require_once ${o.documentRoot} . '/wp-load.php';
		global $wpdb;
		$row = $wpdb->get_row("SELECT option_value FROM {$wpdb->options} WHERE option_name = 'siteurl'");
		echo $row ? $row->option_value : '';
		`
  })).text.trim() || null;
}
const bi = [
  "wp-content",
  "wp-admin",
  "wp-includes",
  "wp-config.php",
  "wp-config-sample.php"
];
async function vi(e, t) {
  if (await ht(e, t))
    return t;
  const o = await e.listFiles(t);
  if (o.length !== 1)
    return null;
  const n = G(t, o[0]);
  return await e.isDir(n) && await ht(e, n) ? n : null;
}
async function ht(e, t) {
  for (const o of bi)
    if (await e.fileExists(G(t, o)))
      return !0;
  return !1;
}
async function Cr(e, t) {
  await e.fileExists(t) && (await e.isDir(t) ? await e.rmdir(t) : await e.unlink(t));
}
async function Pi(e) {
  const t = await e.request({
    url: "/wp-admin/export.php?download=true&content=all"
  });
  return new File([t.bytes], "export.xml");
}
const Ct = async (e, { zipFile: t, zipPath: o, extractToPath: n }) => {
  if (o)
    ae.warn(
      'The "zipPath" option of the unzip() Blueprint step is deprecated and will be removed. Use "zipFile" instead.'
    );
  else if (!t)
    throw new Error("Either zipPath or zipFile must be provided");
  await Qr(e, t || o, n);
};
async function It(e, {
  targetPath: t,
  zipFile: o,
  ifAlreadyInstalled: n = "overwrite",
  targetFolderName: l = ""
}) {
  const r = o.name.replace(/\.zip$/, ""), u = G(await e.documentRoot, "wp-content"), f = G(u, Qe()), h = G(f, "assets", r);
  await e.fileExists(h) && await e.rmdir(f, {
    recursive: !0
  }), await e.mkdir(f);
  try {
    await Ct(e, {
      zipFile: o,
      extractToPath: h
    });
    let _ = await e.listFiles(h, {
      prependPath: !0
    });
    _ = _.filter((m) => !m.endsWith("/__MACOSX"));
    const y = _.length === 1 && await e.isDir(_[0]);
    let P, k = "";
    y ? (k = _[0], P = _[0].split("/").pop()) : (k = h, P = r), l && l.length && (P = l);
    const q = `${t}/${P}`;
    if (await e.fileExists(q)) {
      if (!await e.isDir(q))
        throw new Error(
          `Cannot install asset ${P} to ${q} because a file with the same name already exists. Note it's a file, not a directory! Is this by mistake?`
        );
      if (n === "overwrite")
        await e.rmdir(q, {
          recursive: !0
        });
      else {
        if (n === "skip")
          return {
            assetFolderPath: q,
            assetFolderName: P,
            installationStatus: "skipped-already-existed"
          };
        throw new Error(
          `Cannot install asset ${P} to ${t} because it already exists and the ifAlreadyInstalled option was set to ${n}`
        );
      }
    }
    return await e.mv(k, q), {
      assetFolderPath: q,
      assetFolderName: P,
      installationStatus: "installed"
    };
  } finally {
    await e.rmdir(f, {
      recursive: !0
    });
  }
}
const zr = "PLAYGROUND_ACTIVATION_OPTIONS:", $i = async (e, { pluginData: t, pluginZipFile: o, ifAlreadyInstalled: n, options: l = {} }, s) => {
  o && (t = o, ae.warn(
    'The "pluginZipFile" option is deprecated. Use "pluginData" instead.'
  ));
  let r = "", u = "", f = "installed", h = !1;
  const _ = () => l.humanReadableName || u, y = async (P) => {
    if (P.name.toLowerCase().endsWith(".zip"))
      return !0;
    const k = new Uint8Array(await P.arrayBuffer(), 0, 4);
    return k[0] === 80 && k[1] === 75 && k[2] === 3 && k[3] === 4;
  };
  try {
    const P = G(
      await e.documentRoot,
      "wp-content",
      "plugins"
    ), k = "targetFolderName" in l ? l.targetFolderName : "";
    if (t instanceof File)
      if (await y(t)) {
        const m = t.name.split("/").pop() || "plugin.zip";
        u = Er(m), s == null || s.tracker.setCaption(
          `Installing the ${_()} plugin`
        );
        const j = await It(e, {
          ifAlreadyInstalled: n,
          zipFile: t,
          targetPath: `${await e.documentRoot}/wp-content/plugins`,
          targetFolderName: k
        });
        r = j.assetFolderPath, u = j.assetFolderName, f = j.installationStatus;
      } else if (t.name.endsWith(".php")) {
        const m = G(
          P,
          t.name
        );
        await rt(e, {
          path: m,
          data: t
        }), r = m, u = t.name;
      } else
        throw new Error(
          "pluginData looks like a file but does not look like a .zip or .php file."
        );
    else if (t) {
      u = t.name, s == null || s.tracker.setCaption(
        `Installing the ${_()} plugin`
      );
      const m = G(
        P,
        k || t.name
      );
      r = m;
      let j = !0;
      if (await e.fileExists(m)) {
        if (!await e.isDir(m))
          throw new Error(
            `Cannot install plugin ${u} to ${m} because a file with the same name already exists. Note it's a file, not a directory! Is this by mistake?`
          );
        if ((n ?? "overwrite") === "skip")
          j = !1, f = "skipped-already-existed";
        else if (n === "error")
          throw new Error(
            `Cannot install plugin ${u} to ${m} because it already exists and the ifAlreadyInstalled option was set to ${n}`
          );
      }
      j && await Zr(
        e,
        m,
        t.files,
        {
          rmRoot: !0
        }
      );
    }
    if (h = !!r, "activate" in l ? l.activate : !0) {
      let m;
      l.activationOptions !== void 0 && (m = await Oi(
        e,
        r,
        l.activationOptions
      ));
      try {
        await At(
          e,
          {
            pluginPath: r,
            pluginName: _()
          },
          s
        );
      } finally {
        m && await ki(
          e,
          m
        );
      }
    }
    return { assetPath: r, installationStatus: f };
  } catch (P) {
    if (l.onError === "skip-plugin") {
      const k = _() || "unknown plugin";
      return ae.warn(
        `Skipping plugin installation for ${k} after failure: ${P instanceof Error ? P.message : String(P)}`
      ), h ? { assetPath: r, installationStatus: f } : void 0;
    }
    throw P;
  }
};
async function Oi(e, t, o) {
  const n = await e.documentRoot, l = await e.run({
    code: `<?php
ob_start();
define('WP_ADMIN', true);
require_once getenv('DOCROOT') . "/wp-load.php";
require_once getenv('DOCROOT') . "/wp-admin/includes/plugin.php";

$payload_prefix = getenv('ACTIVATION_OPTIONS_PAYLOAD_PREFIX');
$plugin_path = getenv('PLUGIN_PATH');
$plugin_file = '';
if (is_dir($plugin_path)) {
	foreach ((glob(rtrim($plugin_path, '/') . '/*.php') ?: array()) as $file) {
		$info = get_plugin_data($file, false, false);
		if (!empty($info['Name'])) {
			$plugin_file = $file;
			break;
		}
	}
} else {
	$plugin_dir = rtrim(WP_PLUGIN_DIR, '/');
	$plugin_file = $plugin_path;
	if (strpos($plugin_file, $plugin_dir . '/') !== 0 && file_exists($plugin_dir . '/' . $plugin_file)) {
		$plugin_file = $plugin_dir . '/' . $plugin_file;
	}
}

if (!$plugin_file || !file_exists($plugin_file)) {
	ob_end_clean();
	// Prefix the JSON payload so JS can find it even if plugin bootstrap
	// code prints notices or other output during this request.
	echo $payload_prefix . json_encode(array('error' => 'Could not find plugin file for activation options.'));
	exit;
}

$options_json = getenv('ACTIVATION_OPTIONS_JSON');
$options = json_decode($options_json ?: '', true);
if (!is_array($options)) {
	ob_end_clean();
	// Prefix the JSON payload so JS can find it even if plugin bootstrap
	// code prints notices or other output during this request.
	echo $payload_prefix . json_encode(array('error' => 'Could not decode plugin activation options.'));
	exit;
}
$option_name = 'blueprint_activation_' . plugin_basename($plugin_file);
update_option($option_name, $options);
ob_end_clean();
// Prefix the JSON payload so JS can find it even if plugin bootstrap
// code prints notices or other output during this request.
echo $payload_prefix . json_encode(array('optionName' => $option_name));
`,
    env: {
      DOCROOT: n,
      PLUGIN_PATH: t,
      ACTIVATION_OPTIONS_JSON: JSON.stringify(o),
      ACTIVATION_OPTIONS_PAYLOAD_PREFIX: zr
    }
  }), s = Ei(l.text);
  if (s != null && s.error)
    throw new Error(String(s.error));
  if (!(s != null && s.optionName) || typeof s.optionName != "string")
    throw new Error("Could not determine plugin activation options name.");
  return s.optionName;
}
async function ki(e, t) {
  await e.run({
    code: `<?php
require_once getenv('DOCROOT') . "/wp-load.php";
delete_option(getenv('OPTION_NAME'));
`,
    env: {
      DOCROOT: await e.documentRoot,
      OPTION_NAME: t
    }
  });
}
function Ei(e) {
  const t = e || "", o = t.lastIndexOf(zr);
  if (o === -1)
    return;
  const n = t.slice(o + zr.length).trimStart().split(/\r?\n/, 1)[0].trim();
  if (n)
    try {
      return JSON.parse(n);
    } catch {
      throw new Error("Could not parse plugin activation options payload.");
    }
}
const Ti = async (e, { themeData: t, themeZipFile: o, ifAlreadyInstalled: n, options: l = {} }, s) => {
  o && (t = o, ae.warn(
    'The "themeZipFile" option is deprecated. Use "themeData" instead.'
  ));
  const r = l.onError ?? "throw";
  let u = "", f = "", h = "installed", _ = !1;
  const y = () => l.humanReadableName || f;
  try {
    const P = "targetFolderName" in l ? l.targetFolderName : "";
    let k = "";
    if (t instanceof File) {
      const j = t.name.split("/").pop() || "theme.zip";
      f = Er(j), s == null || s.tracker.setCaption(
        `Installing the ${y()} theme`
      );
      const W = await It(e, {
        ifAlreadyInstalled: n,
        zipFile: t,
        targetPath: `${await e.documentRoot}/wp-content/themes`,
        targetFolderName: P
      });
      k = W.assetFolderName, u = W.assetFolderPath, h = W.installationStatus;
    } else {
      if (f = t.name, k = P || f, !k || Le(k) !== k)
        throw new Error(
          "Theme folder name must be a single directory name."
        );
      s == null || s.tracker.setCaption(
        `Installing the ${y()} theme`
      );
      const j = G(
        await e.documentRoot,
        "wp-content",
        "themes",
        k
      );
      u = j;
      let W = !0;
      if (await e.fileExists(j)) {
        if (!await e.isDir(j))
          throw new Error(
            `Cannot install theme ${k} to ${j} because a file with the same name already exists. Note it's a file, not a directory! Is this by mistake?`
          );
        if ((n ?? "overwrite") === "skip")
          W = !1, h = "skipped-already-existed";
        else if (n === "error")
          throw new Error(
            `Cannot install theme ${k} to ${j} because it already exists and the ifAlreadyInstalled option was set to ${n}`
          );
      }
      W && await Zr(
        e,
        j,
        t.files,
        {
          rmRoot: !0
        }
      );
    }
    return _ = !!u, ("activate" in l ? l.activate : !0) && await jt(
      e,
      {
        themeFolderName: k
      },
      s
    ), ("importStarterContent" in l ? l.importStarterContent : !1) && await Ft(
      e,
      {
        themeSlug: k
      },
      s
    ), { assetPath: u, installationStatus: h };
  } catch (P) {
    if (r === "skip-theme") {
      const k = y() || "unknown theme";
      return ae.warn(
        `Skipping theme installation for ${k} after failure: ${P instanceof Error ? P.message : String(P)}`
      ), _ ? { assetPath: u, installationStatus: h } : void 0;
    }
    throw P;
  }
}, Ri = async (e, { username: t = "admin" } = {}, o) => {
  o == null || o.tracker.setCaption((o == null ? void 0 : o.initialCaption) || "Logging in"), e.defineConstant("PLAYGROUND_AUTO_LOGIN_AS_USER", t);
}, Si = async (e, t, o) => {
  var h;
  (h = o == null ? void 0 : o.tracker) == null || h.setCaption("Resetting WordPress data");
  const n = await e.documentRoot, l = new Set(t.contentTypes ?? []), s = t.contentTypes === void 0, r = [
    l.has("posts") ? "post" : void 0,
    l.has("pages") ? "page" : void 0
  ].filter((_) => _ !== void 0), u = s || l.has("posts"), f = l.has("comments");
  await e.run({
    env: {
      DOCROOT: n,
      PLAYGROUND_RESET_ALL_POST_TYPES: s ? "1" : "0",
      PLAYGROUND_RESET_POST_TYPES: JSON.stringify(r),
      PLAYGROUND_RESET_POSTS: u ? "1" : "0",
      PLAYGROUND_RESET_COMMENTS: s || f ? "1" : "0"
    },
    code: `<?php
		require getenv('DOCROOT') . '/wp-load.php';

		$remove_all_post_types = getenv('PLAYGROUND_RESET_ALL_POST_TYPES') === '1';
		$post_types = json_decode(getenv('PLAYGROUND_RESET_POST_TYPES'), true);
		if (!is_array($post_types)) {
			throw new RuntimeException('Invalid post types passed to resetData.');
		}

		if ($remove_all_post_types) {
			$post_ids = $wpdb->get_col(
				"SELECT ID FROM {$wpdb->posts} ORDER BY ID DESC"
			);
		} elseif (count($post_types) > 0) {
			$placeholders = implode(', ', array_fill(0, count($post_types), '%s'));
			$post_ids = $wpdb->get_col($wpdb->prepare(
				"SELECT ID FROM {$wpdb->posts} " .
				"WHERE post_type IN ($placeholders) ORDER BY ID DESC",
				...$post_types
			));
		} else {
			$post_ids = [];
		}

		foreach ($post_ids as $post_id) {
			wp_delete_post((int) $post_id, true);
		}

		// WordPress refreshes this cache before deleting the post row, so removing
		// the last published post leaves the cache set to true.
		if (getenv('PLAYGROUND_RESET_POSTS') === '1') {
			delete_option('wp_calendar_block_has_published_posts');
		}

		$remove_comments = getenv('PLAYGROUND_RESET_COMMENTS') === '1';
		if ($remove_comments) {
			$comment_ids = $wpdb->get_col(
				"SELECT comment_ID FROM {$wpdb->comments}"
			);
			foreach ($comment_ids as $comment_id) {
				wp_delete_comment((int) $comment_id, true);
			}
		}

		$reset_sequence_if_empty = static function($table_name) use ($wpdb) {
			$count = $wpdb->get_var("SELECT COUNT(*) FROM {$table_name}");
			if ((int) $count !== 0) {
				return;
			}
			if (isset($GLOBALS['@pdo'])) {
				$statement = $GLOBALS['@pdo']->prepare(
					'DELETE FROM SQLITE_SEQUENCE WHERE NAME = :table_name'
				);
				$statement->execute([':table_name' => $table_name]);
				return;
			}
			$wpdb->query("ALTER TABLE {$table_name} AUTO_INCREMENT = 1");
		};

		if ($remove_all_post_types || count($post_types) > 0) {
			$reset_sequence_if_empty($wpdb->posts);
			$reset_sequence_if_empty($wpdb->postmeta);
		}
		if ($remove_comments || $remove_all_post_types || count($post_types) > 0) {
			$reset_sequence_if_empty($wpdb->comments);
			$reset_sequence_if_empty($wpdb->commentmeta);
		}
		`
  });
}, Ai = async (e, { options: t }) => {
  await e.request({
    url: "/wp-admin/install.php?step=2",
    method: "POST",
    body: {
      language: "en",
      prefix: "wp_",
      weblog_title: "My WordPress Website",
      user_name: t.adminPassword || "admin",
      admin_password: t.adminPassword || "password",
      // The installation wizard demands typing the same password twice
      admin_password2: t.adminPassword || "password",
      Submit: "Install WordPress",
      pw_weak: "1",
      admin_email: "admin@localhost.com"
    }
  });
}, ji = async (e) => {
  const t = "/tmp/wordpress-playground.zip", o = "/tmp/playground-export.json", n = await e.documentRoot, l = G(n, "wp-content"), s = await e.absoluteUrl;
  await e.writeFile(
    o,
    new TextEncoder().encode(JSON.stringify({ formatVersion: 2, siteUrl: s }))
  );
  const r = {
    [o]: "playground-export.json",
    [G(n, "wp-config.php")]: "wp-config.php"
  }, u = (await Vr(
    e,
    l
  )).map((_) => G(l, _)), f = Jr({
    zipPath: t,
    wpContentPath: l,
    documentRoot: n,
    excludedPaths: u,
    additionalPaths: r
  });
  await Li(
    e,
    `zipDir(${f.wpContentPath}, ${f.zipPath}, array(
			'exclude_paths' => ${f.excludedPaths},
			'zip_root'      => ${f.documentRoot},
			'additional_paths' => ${f.additionalPaths}
		));`
  );
  const h = await e.readFileAsBuffer(t);
  return e.unlink(t), e.unlink(o), h;
}, qi = `<?php

function zipDir($root, $output, $options = array())
{
    $root = rtrim($root, '/');
    $additionalPaths = array_key_exists('additional_paths', $options) ? $options['additional_paths'] : array();
    $excludePaths = array_key_exists('exclude_paths', $options) ? $options['exclude_paths'] : array();
    $zip_root = array_key_exists('zip_root', $options) ? $options['zip_root'] : $root;

    $zip = new ZipArchive;
    $res = $zip->open($output, ZipArchive::CREATE);
    if ($res === TRUE) {
        $directories = array(
            $root . '/'
        );
        while (sizeof($directories)) {
            $current_dir = array_pop($directories);

            if ($handle = opendir($current_dir)) {
                while (false !== ($entry = readdir($handle))) {
                    if ($entry == '.' || $entry == '..') {
                        continue;
                    }

                    $entry = join_paths($current_dir, $entry);
                    if (in_array($entry, $excludePaths)) {
                        continue;
                    }
                    if (is_dir($entry)) {
                        $directory_path = $entry . '/';
                        array_push($directories, $directory_path);
                    } else if (is_file($entry)) {
                        // ensure compliance with zip spec by only using relative paths for files
                        $zip->addFile($entry, ltrim(substr($entry, strlen($zip_root)), '/'));
                    }
                }
                closedir($handle);
            }
        }
        foreach ($additionalPaths as $disk_path => $zip_path) {
            $zip->addFile($disk_path, $zip_path);
        }
        $zip->close();
        chmod($output, 0777);
    }
}

function join_paths()
{
    $paths = array();

    foreach (func_get_args() as $arg) {
        if ($arg !== '') {
            $paths[] = $arg;
        }
    }

    return preg_replace('#/+#', '/', join('/', $paths));
}
`;
async function Li(e, t) {
  return await e.run({
    code: qi + t
  });
}
const Ni = async (e, t) => {
  const l = (await (await fetch(
    `https://api.wordpress.org/translations/core/1.0/?version=${e}`
  )).json()).translations.find(
    (s) => s.language.toLowerCase() === t.toLowerCase()
  );
  if (!l)
    throw new Error(
      `Failed to get ${t} translation package for WordPress ${e}.`
    );
  return l.package;
}, xi = async (e, { language: t }, o) => {
  o == null || o.tracker.setCaption((o == null ? void 0 : o.initialCaption) || "Translating");
  const n = await e.documentRoot;
  await e.defineConstant("WPLANG", t), await e.run({
    code: `<?php
		require_once ${ce(n)} . '/wp-load.php';
		update_option('WPLANG', ${ce(t)});
		`
  });
  const l = (await e.run({
    code: `<?php
			require '${n}/wp-includes/version.php';
			echo $wp_version;
		`
  })).text, s = [
    {
      url: await Ni(l, t),
      type: "core"
    }
  ], u = (await e.run({
    code: `<?php
		require_once('${n}/wp-load.php');
		require_once('${n}/wp-admin/includes/plugin.php');
		echo json_encode(
			array_values(
				array_map(
					function($plugin) {
						return [
							'slug'    => $plugin['TextDomain'],
							'version' => $plugin['Version']
						];
					},
					array_filter(
						get_plugins(),
						function($plugin) {
							return !empty($plugin['TextDomain']);
						}
					)
				)
			)
		);`
  })).json;
  for (const { slug: P, version: k } of u)
    s.push({
      url: `https://downloads.wordpress.org/translation/plugin/${P}/${k}/${t}.zip`,
      type: "plugin"
    });
  const h = (await e.run({
    code: `<?php
		require_once('${n}/wp-load.php');
		require_once('${n}/wp-admin/includes/theme.php');
		echo json_encode(
			array_values(
				array_map(
					function($theme) {
						return [
							'slug'    => $theme->get('TextDomain'),
							'version' => $theme->get('Version')
						];
					},
					wp_get_themes()
				)
			)
		);`
  })).json;
  for (const { slug: P, version: k } of h)
    s.push({
      url: `https://downloads.wordpress.org/translation/theme/${P}/${k}/${t}.zip`,
      type: "theme"
    });
  await e.isDir(`${n}/wp-content/languages/plugins`) || await e.mkdir(`${n}/wp-content/languages/plugins`), await e.isDir(`${n}/wp-content/languages/themes`) || await e.mkdir(`${n}/wp-content/languages/themes`);
  const _ = new kt({ concurrency: 5 }), y = s.map(
    ({ url: P, type: k }) => _.run(async () => {
      try {
        const q = await fetch(P);
        if (!q.ok)
          throw new Error(
            `Failed to download translations for ${k}: ${q.statusText}`
          );
        let m = `${n}/wp-content/languages`;
        k === "plugin" ? m += "/plugins" : k === "theme" && (m += "/themes"), await Qr(
          e,
          new File(
            [await q.arrayBuffer()],
            `${t}-${k}.zip`
          ),
          m
        );
      } catch (q) {
        if (k === "core")
          throw new Error(
            `Failed to download translations for WordPress. Please check if the language code ${t} is correct. You can find all available languages and translations on https://translate.wordpress.org/.`
          );
        ae.warn(
          `Error downloading translations for ${k}: ${q}`
        );
      }
    })
  );
  await Promise.all(y);
}, Fi = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  activatePlugin: At,
  activateTheme: jt,
  assertWpCli: et,
  cp: pi,
  defaultWpCliPath: Tr,
  defaultWpCliResource: Lt,
  defineSiteUrl: xt,
  defineWpConfigConsts: Kr,
  enableMultisite: ai,
  exportWXR: Pi,
  importThemeStarterContent: Ft,
  importWordPressFiles: gi,
  importWxr: di,
  installPlugin: $i,
  installTheme: Ti,
  login: Ri,
  mkdir: ui,
  mv: li,
  request: ti,
  resetData: Si,
  rm: Mr,
  rmdir: fi,
  runPHP: Xs,
  runPHPWithOptions: Ks,
  runSql: ri,
  runWpInstallationWizard: Ai,
  setSiteLanguage: xi,
  setSiteOptions: qt,
  unzip: Ct,
  updateUserMeta: ii,
  wpCLI: Nt,
  writeFile: rt,
  writeFiles: ci,
  zipWpContent: ji
}, Symbol.toStringTag, { value: "Module" })), Ci = {
  properties: {
    landingPage: {
      type: "string",
      description: "The URL to navigate to after the blueprint has been run."
    },
    description: {
      type: "string",
      description: "Optional description. It doesn't do anything but is exposed as a courtesy to developers who may want to document which blueprint file does what.",
      deprecated: "Use meta.description instead."
    },
    meta: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "A clear and concise name for your Blueprint."
        },
        description: {
          type: "string",
          description: "A brief explanation of what your Blueprint offers."
        },
        author: {
          type: "string",
          description: "A GitHub username of the author of this Blueprint."
        },
        categories: {
          type: "array",
          items: { type: "string" },
          description: "Relevant categories to help users find your Blueprint in the future Blueprints section on WordPress.org."
        }
      },
      required: ["title", "author"],
      additionalProperties: !1,
      description: "Optional metadata. Used by the Blueprints gallery at https://github.com/WordPress/blueprints"
    },
    preferredVersions: {
      type: "object",
      properties: {
        php: {
          anyOf: [
            { $ref: "#/definitions/BlueprintPHPVersion" },
            { type: "string", const: "latest" }
          ],
          description: `The preferred PHP version to use. If not specified, the latest supported version will be used.

Note: PHP 7.2 and 7.3 are deprecated and will be automatically upgraded to 7.4.`
        },
        wp: {
          anyOf: [
            { type: "string" },
            { type: "string", const: "latest" },
            { type: "boolean", const: !1 }
          ],
          description: "The preferred WordPress version to use, or `false` to boot a PHP-only Playground without downloading or installing WordPress. If not specified, the latest supported version will be used.\n\nWhen set to `false`, WordPress-specific Blueprint fields (`plugins`, `siteOptions`, `login`, and WordPress-only steps) are rejected at compile time."
        }
      },
      required: ["php", "wp"],
      additionalProperties: !1,
      description: "The preferred PHP and WordPress versions to use."
    },
    features: {
      type: "object",
      properties: {
        intl: {
          type: "boolean",
          description: "Should boot with support for Intl dynamic extension"
        },
        networking: {
          type: "boolean",
          description: "Should boot with support for network request via wp_safe_remote_get?"
        }
      },
      additionalProperties: !1
    },
    extraLibraries: {
      type: "array",
      items: { $ref: "#/definitions/ExtraLibrary" },
      description: "Extra libraries to preload into the Playground instance."
    },
    constants: {
      $ref: "#/definitions/PHPConstants",
      description: "PHP Constants to define on every request"
    },
    plugins: {
      type: "array",
      items: {
        anyOf: [
          { type: "string" },
          { $ref: "#/definitions/FileReference" }
        ]
      },
      description: "WordPress plugins to install and activate"
    },
    siteOptions: {
      type: "object",
      additionalProperties: { type: "string" },
      properties: {
        blogname: { type: "string", description: "The site title" }
      },
      description: "WordPress site options to define"
    },
    login: {
      anyOf: [
        { type: "boolean" },
        {
          type: "object",
          properties: {
            username: { type: "string" },
            password: { type: "string" }
          },
          required: ["username", "password"],
          additionalProperties: !1
        }
      ],
      description: "User to log in as. If true, logs the user in as admin/password."
    },
    phpExtensionBundles: {
      deprecated: "No longer used. Feel free to remove it from your Blueprint."
    },
    steps: {
      type: "array",
      items: {
        anyOf: [
          { $ref: "#/definitions/StepDefinition" },
          { type: "string" },
          { not: {} },
          { type: "boolean", const: !1 },
          { type: "null" }
        ]
      },
      description: "The steps to run after every other operation in this Blueprint was executed."
    },
    $schema: { type: "string" }
  }
}, Ii = {
  additionalProperties: { type: ["string", "boolean", "number"] }
}, tt = Object.prototype.hasOwnProperty, Ui = {
  enum: ["8.5", "8.4", "8.3", "8.2", "8.1", "8.0", "7.4"]
}, Wi = { enum: ["5.2"] };
function Ze(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  const u = r;
  let f = !1;
  const h = r;
  if (typeof e != "string") {
    const y = {
      instancePath: t,
      schemaPath: "#/definitions/PHPNextVersion/type",
      keyword: "type",
      params: { type: "string" },
      message: "must be string"
    };
    s === null ? s = [y] : s.push(y), r++;
  }
  if (e !== "next") {
    const y = {
      instancePath: t,
      schemaPath: "#/definitions/PHPNextVersion/const",
      keyword: "const",
      params: { allowedValue: "next" },
      message: "must be equal to constant"
    };
    s === null ? s = [y] : s.push(y), r++;
  }
  var _ = h === r;
  if (f = f || _, !f) {
    const y = r;
    if (typeof e != "string") {
      const k = {
        instancePath: t,
        schemaPath: "#/definitions/SupportedPHPVersion/type",
        keyword: "type",
        params: { type: "string" },
        message: "must be string"
      };
      s === null ? s = [k] : s.push(k), r++;
    }
    if (!(e === "8.5" || e === "8.4" || e === "8.3" || e === "8.2" || e === "8.1" || e === "8.0" || e === "7.4")) {
      const k = {
        instancePath: t,
        schemaPath: "#/definitions/SupportedPHPVersion/enum",
        keyword: "enum",
        params: { allowedValues: Ui.enum },
        message: "must be equal to one of the allowed values"
      };
      s === null ? s = [k] : s.push(k), r++;
    }
    var _ = y === r;
    if (f = f || _, !f) {
      const k = r;
      if (typeof e != "string") {
        const m = {
          instancePath: t,
          schemaPath: "#/definitions/LegacyPHPVersion/type",
          keyword: "type",
          params: { type: "string" },
          message: "must be string"
        };
        s === null ? s = [m] : s.push(m), r++;
      }
      if (e !== "5.2") {
        const m = {
          instancePath: t,
          schemaPath: "#/definitions/LegacyPHPVersion/enum",
          keyword: "enum",
          params: { allowedValues: Wi.enum },
          message: "must be equal to one of the allowed values"
        };
        s === null ? s = [m] : s.push(m), r++;
      }
      var _ = k === r;
      f = f || _;
    }
  }
  if (f)
    r = u, s !== null && (u ? s.length = u : s = null);
  else {
    const y = {
      instancePath: t,
      schemaPath: "#/anyOf",
      keyword: "anyOf",
      params: {},
      message: "must match a schema in anyOf"
    };
    return s === null ? s = [y] : s.push(y), r++, Ze.errors = s, !1;
  }
  return Ze.errors = s, r === 0;
}
function Ge(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  const u = r;
  let f = !1;
  const h = r;
  Ze(e, {
    instancePath: t,
    parentData: o,
    parentDataProperty: n,
    rootData: l
  }) || (s = s === null ? Ze.errors : s.concat(Ze.errors), r = s.length);
  var _ = h === r;
  if (f = f || _, !f) {
    const y = r;
    if (typeof e != "string") {
      const k = {
        instancePath: t,
        schemaPath: "#/anyOf/1/type",
        keyword: "type",
        params: { type: "string" },
        message: "must be string"
      };
      s === null ? s = [k] : s.push(k), r++;
    }
    if (e !== "7.2") {
      const k = {
        instancePath: t,
        schemaPath: "#/anyOf/1/const",
        keyword: "const",
        params: { allowedValue: "7.2" },
        message: "must be equal to constant"
      };
      s === null ? s = [k] : s.push(k), r++;
    }
    var _ = y === r;
    if (f = f || _, !f) {
      const k = r;
      if (typeof e != "string") {
        const m = {
          instancePath: t,
          schemaPath: "#/anyOf/2/type",
          keyword: "type",
          params: { type: "string" },
          message: "must be string"
        };
        s === null ? s = [m] : s.push(m), r++;
      }
      if (e !== "7.3") {
        const m = {
          instancePath: t,
          schemaPath: "#/anyOf/2/const",
          keyword: "const",
          params: { allowedValue: "7.3" },
          message: "must be equal to constant"
        };
        s === null ? s = [m] : s.push(m), r++;
      }
      var _ = k === r;
      f = f || _;
    }
  }
  if (f)
    r = u, s !== null && (u ? s.length = u : s = null);
  else {
    const y = {
      instancePath: t,
      schemaPath: "#/anyOf",
      keyword: "anyOf",
      params: {},
      message: "must match a schema in anyOf"
    };
    return s === null ? s = [y] : s.push(y), r++, Ge.errors = s, !1;
  }
  return Ge.errors = s, r === 0;
}
const Ir = { validate: re }, Di = {
  enum: ["branch", "tag", "commit", "refname"]
};
function me(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  if (e && typeof e == "object" && !Array.isArray(e)) {
    let f;
    if (e.resource === void 0 && (f = "resource") || e.url === void 0 && (f = "url") || e.ref === void 0 && (f = "ref"))
      return me.errors = [
        {
          instancePath: t,
          schemaPath: "#/required",
          keyword: "required",
          params: { missingProperty: f },
          message: "must have required property '" + f + "'"
        }
      ], !1;
    for (const h in e)
      if (!(h === "resource" || h === "url" || h === "ref" || h === "refType" || h === "path" || h === ".git"))
        return me.errors = [
          {
            instancePath: t,
            schemaPath: "#/additionalProperties",
            keyword: "additionalProperties",
            params: { additionalProperty: h },
            message: "must NOT have additional properties"
          }
        ], !1;
    {
      if (e.resource !== void 0) {
        let h = e.resource;
        const _ = r;
        if (typeof h != "string")
          return me.errors = [
            {
              instancePath: t + "/resource",
              schemaPath: "#/properties/resource/type",
              keyword: "type",
              params: { type: "string" },
              message: "must be string"
            }
          ], !1;
        if (h !== "git:directory")
          return me.errors = [
            {
              instancePath: t + "/resource",
              schemaPath: "#/properties/resource/const",
              keyword: "const",
              params: { allowedValue: "git:directory" },
              message: "must be equal to constant"
            }
          ], !1;
        var u = _ === r;
      } else
        var u = !0;
      if (u) {
        if (e.url !== void 0) {
          const h = r;
          if (typeof e.url != "string")
            return me.errors = [
              {
                instancePath: t + "/url",
                schemaPath: "#/properties/url/type",
                keyword: "type",
                params: { type: "string" },
                message: "must be string"
              }
            ], !1;
          var u = h === r;
        } else
          var u = !0;
        if (u) {
          if (e.ref !== void 0) {
            const h = r;
            if (typeof e.ref != "string")
              return me.errors = [
                {
                  instancePath: t + "/ref",
                  schemaPath: "#/properties/ref/type",
                  keyword: "type",
                  params: { type: "string" },
                  message: "must be string"
                }
              ], !1;
            var u = h === r;
          } else
            var u = !0;
          if (u) {
            if (e.refType !== void 0) {
              let h = e.refType;
              const _ = r;
              if (typeof h != "string")
                return me.errors = [
                  {
                    instancePath: t + "/refType",
                    schemaPath: "#/definitions/GitDirectoryRefType/type",
                    keyword: "type",
                    params: { type: "string" },
                    message: "must be string"
                  }
                ], !1;
              if (!(h === "branch" || h === "tag" || h === "commit" || h === "refname"))
                return me.errors = [
                  {
                    instancePath: t + "/refType",
                    schemaPath: "#/definitions/GitDirectoryRefType/enum",
                    keyword: "enum",
                    params: {
                      allowedValues: Di.enum
                    },
                    message: "must be equal to one of the allowed values"
                  }
                ], !1;
              var u = _ === r;
            } else
              var u = !0;
            if (u) {
              if (e.path !== void 0) {
                const h = r;
                if (typeof e.path != "string")
                  return me.errors = [
                    {
                      instancePath: t + "/path",
                      schemaPath: "#/properties/path/type",
                      keyword: "type",
                      params: { type: "string" },
                      message: "must be string"
                    }
                  ], !1;
                var u = h === r;
              } else
                var u = !0;
              if (u)
                if (e[".git"] !== void 0) {
                  const h = r;
                  if (typeof e[".git"] != "boolean")
                    return me.errors = [
                      {
                        instancePath: t + "/.git",
                        schemaPath: "#/properties/.git/type",
                        keyword: "type",
                        params: {
                          type: "boolean"
                        },
                        message: "must be boolean"
                      }
                    ], !1;
                  var u = h === r;
                } else
                  var u = !0;
            }
          }
        }
      }
    }
  } else
    return me.errors = [
      {
        instancePath: t,
        schemaPath: "#/type",
        keyword: "type",
        params: { type: "object" },
        message: "must be object"
      }
    ], !1;
  return me.errors = s, r === 0;
}
const Bi = {
  additionalProperties: {
    anyOf: [
      { $ref: "#/definitions/FileTree" },
      { type: ["object", "string"] }
    ]
  }
}, Ur = { validate: qe };
function qe(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  if (r === 0)
    if (e && typeof e == "object" && !Array.isArray(e))
      for (const h in e) {
        let _ = e[h];
        const y = r, P = r;
        let k = !1;
        const q = r;
        Ur.validate(_, {
          instancePath: t + "/" + h.replace(/~/g, "~0").replace(/\//g, "~1"),
          parentData: e,
          parentDataProperty: h,
          rootData: l
        }) || (s = s === null ? Ur.validate.errors : s.concat(Ur.validate.errors), r = s.length);
        var u = q === r;
        if (k = k || u, !k) {
          const m = r;
          if (!(_ && typeof _ == "object" && !Array.isArray(_)) && typeof _ != "string") {
            const W = {
              instancePath: t + "/" + h.replace(/~/g, "~0").replace(/\//g, "~1"),
              schemaPath: "#/additionalProperties/anyOf/1/type",
              keyword: "type",
              params: {
                type: Bi.additionalProperties.anyOf[1].type
              },
              message: "must be object,string"
            };
            s === null ? s = [W] : s.push(W), r++;
          }
          var u = m === r;
          k = k || u;
        }
        if (k)
          r = P, s !== null && (P ? s.length = P : s = null);
        else {
          const m = {
            instancePath: t + "/" + h.replace(/~/g, "~0").replace(/\//g, "~1"),
            schemaPath: "#/additionalProperties/anyOf",
            keyword: "anyOf",
            params: {},
            message: "must match a schema in anyOf"
          };
          return s === null ? s = [m] : s.push(m), r++, qe.errors = s, !1;
        }
        var f = y === r;
        if (!f)
          break;
      }
    else
      return qe.errors = [
        {
          instancePath: t,
          schemaPath: "#/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object"
        }
      ], !1;
  return qe.errors = s, r === 0;
}
function je(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  if (r === 0)
    if (e && typeof e == "object" && !Array.isArray(e)) {
      let f;
      if (e.files === void 0 && (f = "files") || e.name === void 0 && (f = "name") || e.resource === void 0 && (f = "resource"))
        return je.errors = [
          {
            instancePath: t,
            schemaPath: "#/required",
            keyword: "required",
            params: { missingProperty: f },
            message: "must have required property '" + f + "'"
          }
        ], !1;
      {
        const h = r;
        for (const _ in e)
          if (!(_ === "resource" || _ === "files" || _ === "name"))
            return je.errors = [
              {
                instancePath: t,
                schemaPath: "#/additionalProperties",
                keyword: "additionalProperties",
                params: { additionalProperty: _ },
                message: "must NOT have additional properties"
              }
            ], !1;
        if (h === r) {
          if (e.resource !== void 0) {
            let _ = e.resource;
            const y = r;
            if (typeof _ != "string")
              return je.errors = [
                {
                  instancePath: t + "/resource",
                  schemaPath: "#/properties/resource/type",
                  keyword: "type",
                  params: { type: "string" },
                  message: "must be string"
                }
              ], !1;
            if (_ !== "literal:directory")
              return je.errors = [
                {
                  instancePath: t + "/resource",
                  schemaPath: "#/properties/resource/const",
                  keyword: "const",
                  params: {
                    allowedValue: "literal:directory"
                  },
                  message: "must be equal to constant"
                }
              ], !1;
            var u = y === r;
          } else
            var u = !0;
          if (u) {
            if (e.files !== void 0) {
              const _ = r;
              qe(e.files, {
                instancePath: t + "/files",
                parentData: e,
                parentDataProperty: "files",
                rootData: l
              }) || (s = s === null ? qe.errors : s.concat(qe.errors), r = s.length);
              var u = _ === r;
            } else
              var u = !0;
            if (u)
              if (e.name !== void 0) {
                const _ = r;
                if (typeof e.name != "string")
                  return je.errors = [
                    {
                      instancePath: t + "/name",
                      schemaPath: "#/properties/name/type",
                      keyword: "type",
                      params: { type: "string" },
                      message: "must be string"
                    }
                  ], !1;
                var u = _ === r;
              } else
                var u = !0;
          }
        }
      }
    } else
      return je.errors = [
        {
          instancePath: t,
          schemaPath: "#/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object"
        }
      ], !1;
  return je.errors = s, r === 0;
}
function he(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  const u = r;
  let f = !1;
  const h = r;
  me(e, {
    instancePath: t,
    parentData: o,
    parentDataProperty: n,
    rootData: l
  }) || (s = s === null ? me.errors : s.concat(me.errors), r = s.length);
  var _ = h === r;
  if (f = f || _, !f) {
    const y = r;
    je(e, {
      instancePath: t,
      parentData: o,
      parentDataProperty: n,
      rootData: l
    }) || (s = s === null ? je.errors : s.concat(je.errors), r = s.length);
    var _ = y === r;
    f = f || _;
  }
  if (f)
    r = u, s !== null && (u ? s.length = u : s = null);
  else {
    const y = {
      instancePath: t,
      schemaPath: "#/anyOf",
      keyword: "anyOf",
      params: {},
      message: "must match a schema in anyOf"
    };
    return s === null ? s = [y] : s.push(y), r++, he.errors = s, !1;
  }
  return he.errors = s, r === 0;
}
function ke(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  if (r === 0)
    if (e && typeof e == "object" && !Array.isArray(e)) {
      let h;
      if (e.resource === void 0 && (h = "resource") || e.inner === void 0 && (h = "inner"))
        return ke.errors = [
          {
            instancePath: t,
            schemaPath: "#/required",
            keyword: "required",
            params: { missingProperty: h },
            message: "must have required property '" + h + "'"
          }
        ], !1;
      {
        const _ = r;
        for (const y in e)
          if (!(y === "resource" || y === "inner" || y === "name"))
            return ke.errors = [
              {
                instancePath: t,
                schemaPath: "#/additionalProperties",
                keyword: "additionalProperties",
                params: { additionalProperty: y },
                message: "must NOT have additional properties"
              }
            ], !1;
        if (_ === r) {
          if (e.resource !== void 0) {
            let y = e.resource;
            const P = r;
            if (typeof y != "string")
              return ke.errors = [
                {
                  instancePath: t + "/resource",
                  schemaPath: "#/properties/resource/type",
                  keyword: "type",
                  params: { type: "string" },
                  message: "must be string"
                }
              ], !1;
            if (y !== "zip")
              return ke.errors = [
                {
                  instancePath: t + "/resource",
                  schemaPath: "#/properties/resource/const",
                  keyword: "const",
                  params: { allowedValue: "zip" },
                  message: "must be equal to constant"
                }
              ], !1;
            var u = P === r;
          } else
            var u = !0;
          if (u) {
            if (e.inner !== void 0) {
              let y = e.inner;
              const P = r, k = r;
              let q = !1;
              const m = r;
              Ir.validate(y, {
                instancePath: t + "/inner",
                parentData: e,
                parentDataProperty: "inner",
                rootData: l
              }) || (s = s === null ? Ir.validate.errors : s.concat(
                Ir.validate.errors
              ), r = s.length);
              var f = m === r;
              if (q = q || f, !q) {
                const W = r;
                he(y, {
                  instancePath: t + "/inner",
                  parentData: e,
                  parentDataProperty: "inner",
                  rootData: l
                }) || (s = s === null ? he.errors : s.concat(he.errors), r = s.length);
                var f = W === r;
                q = q || f;
              }
              if (q)
                r = k, s !== null && (k ? s.length = k : s = null);
              else {
                const W = {
                  instancePath: t + "/inner",
                  schemaPath: "#/properties/inner/anyOf",
                  keyword: "anyOf",
                  params: {},
                  message: "must match a schema in anyOf"
                };
                return s === null ? s = [W] : s.push(W), r++, ke.errors = s, !1;
              }
              var u = P === r;
            } else
              var u = !0;
            if (u)
              if (e.name !== void 0) {
                const y = r;
                if (typeof e.name != "string")
                  return ke.errors = [
                    {
                      instancePath: t + "/name",
                      schemaPath: "#/properties/name/type",
                      keyword: "type",
                      params: { type: "string" },
                      message: "must be string"
                    }
                  ], !1;
                var u = y === r;
              } else
                var u = !0;
          }
        }
      }
    } else
      return ke.errors = [
        {
          instancePath: t,
          schemaPath: "#/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object"
        }
      ], !1;
  return ke.errors = s, r === 0;
}
function re(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  const u = r;
  let f = !1;
  const h = r;
  if (r === r)
    if (e && typeof e == "object" && !Array.isArray(e)) {
      let J;
      if (e.resource === void 0 && (J = "resource") || e.path === void 0 && (J = "path")) {
        const K = {
          instancePath: t,
          schemaPath: "#/definitions/VFSReference/required",
          keyword: "required",
          params: { missingProperty: J },
          message: "must have required property '" + J + "'"
        };
        s === null ? s = [K] : s.push(K), r++;
      } else {
        const K = r;
        for (const Q in e)
          if (!(Q === "resource" || Q === "path")) {
            const b = {
              instancePath: t,
              schemaPath: "#/definitions/VFSReference/additionalProperties",
              keyword: "additionalProperties",
              params: { additionalProperty: Q },
              message: "must NOT have additional properties"
            };
            s === null ? s = [b] : s.push(b), r++;
            break;
          }
        if (K === r) {
          if (e.resource !== void 0) {
            let Q = e.resource;
            const b = r;
            if (typeof Q != "string") {
              const S = {
                instancePath: t + "/resource",
                schemaPath: "#/definitions/VFSReference/properties/resource/type",
                keyword: "type",
                params: { type: "string" },
                message: "must be string"
              };
              s === null ? s = [S] : s.push(S), r++;
            }
            if (Q !== "vfs") {
              const S = {
                instancePath: t + "/resource",
                schemaPath: "#/definitions/VFSReference/properties/resource/const",
                keyword: "const",
                params: { allowedValue: "vfs" },
                message: "must be equal to constant"
              };
              s === null ? s = [S] : s.push(S), r++;
            }
            var y = b === r;
          } else
            var y = !0;
          if (y)
            if (e.path !== void 0) {
              const Q = r;
              if (typeof e.path != "string") {
                const S = {
                  instancePath: t + "/path",
                  schemaPath: "#/definitions/VFSReference/properties/path/type",
                  keyword: "type",
                  params: { type: "string" },
                  message: "must be string"
                };
                s === null ? s = [S] : s.push(S), r++;
              }
              var y = Q === r;
            } else
              var y = !0;
        }
      }
    } else {
      const J = {
        instancePath: t,
        schemaPath: "#/definitions/VFSReference/type",
        keyword: "type",
        params: { type: "object" },
        message: "must be object"
      };
      s === null ? s = [J] : s.push(J), r++;
    }
  var P = h === r;
  if (f = f || P, !f) {
    const J = r;
    if (r === r)
      if (e && typeof e == "object" && !Array.isArray(e)) {
        let b;
        if (e.resource === void 0 && (b = "resource") || e.name === void 0 && (b = "name") || e.contents === void 0 && (b = "contents")) {
          const S = {
            instancePath: t,
            schemaPath: "#/definitions/LiteralReference/required",
            keyword: "required",
            params: { missingProperty: b },
            message: "must have required property '" + b + "'"
          };
          s === null ? s = [S] : s.push(S), r++;
        } else {
          const S = r;
          for (const $ in e)
            if (!($ === "resource" || $ === "name" || $ === "contents")) {
              const T = {
                instancePath: t,
                schemaPath: "#/definitions/LiteralReference/additionalProperties",
                keyword: "additionalProperties",
                params: { additionalProperty: $ },
                message: "must NOT have additional properties"
              };
              s === null ? s = [T] : s.push(T), r++;
              break;
            }
          if (S === r) {
            if (e.resource !== void 0) {
              let $ = e.resource;
              const T = r;
              if (typeof $ != "string") {
                const v = {
                  instancePath: t + "/resource",
                  schemaPath: "#/definitions/LiteralReference/properties/resource/type",
                  keyword: "type",
                  params: { type: "string" },
                  message: "must be string"
                };
                s === null ? s = [v] : s.push(v), r++;
              }
              if ($ !== "literal") {
                const v = {
                  instancePath: t + "/resource",
                  schemaPath: "#/definitions/LiteralReference/properties/resource/const",
                  keyword: "const",
                  params: { allowedValue: "literal" },
                  message: "must be equal to constant"
                };
                s === null ? s = [v] : s.push(v), r++;
              }
              var k = T === r;
            } else
              var k = !0;
            if (k) {
              if (e.name !== void 0) {
                const $ = r;
                if (typeof e.name != "string") {
                  const v = {
                    instancePath: t + "/name",
                    schemaPath: "#/definitions/LiteralReference/properties/name/type",
                    keyword: "type",
                    params: { type: "string" },
                    message: "must be string"
                  };
                  s === null ? s = [v] : s.push(v), r++;
                }
                var k = $ === r;
              } else
                var k = !0;
              if (k)
                if (e.contents !== void 0) {
                  let $ = e.contents;
                  const T = r, v = r;
                  let g = !1;
                  const w = r;
                  if (typeof $ != "string") {
                    const O = {
                      instancePath: t + "/contents",
                      schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/0/type",
                      keyword: "type",
                      params: { type: "string" },
                      message: "must be string"
                    };
                    s === null ? s = [O] : s.push(O), r++;
                  }
                  var q = w === r;
                  if (g = g || q, !g) {
                    const O = r;
                    if (r === O)
                      if ($ && typeof $ == "object" && !Array.isArray($)) {
                        let F;
                        if ($.BYTES_PER_ELEMENT === void 0 && (F = "BYTES_PER_ELEMENT") || $.buffer === void 0 && (F = "buffer") || $.byteLength === void 0 && (F = "byteLength") || $.byteOffset === void 0 && (F = "byteOffset") || $.length === void 0 && (F = "length")) {
                          const x = {
                            instancePath: t + "/contents",
                            schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/required",
                            keyword: "required",
                            params: {
                              missingProperty: F
                            },
                            message: "must have required property '" + F + "'"
                          };
                          s === null ? s = [x] : s.push(x), r++;
                        } else {
                          const x = r;
                          for (const C in $)
                            if (!(C === "BYTES_PER_ELEMENT" || C === "buffer" || C === "byteLength" || C === "byteOffset" || C === "length")) {
                              let I = $[C];
                              const ie = r;
                              if (!(typeof I == "number" && isFinite(
                                I
                              ))) {
                                const L = {
                                  instancePath: t + "/contents/" + C.replace(
                                    /~/g,
                                    "~0"
                                  ).replace(
                                    /\//g,
                                    "~1"
                                  ),
                                  schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/additionalProperties/type",
                                  keyword: "type",
                                  params: {
                                    type: "number"
                                  },
                                  message: "must be number"
                                };
                                s === null ? s = [
                                  L
                                ] : s.push(
                                  L
                                ), r++;
                              }
                              var m = ie === r;
                              if (!m)
                                break;
                            }
                          if (x === r) {
                            if ($.BYTES_PER_ELEMENT !== void 0) {
                              let C = $.BYTES_PER_ELEMENT;
                              const I = r;
                              if (!(typeof C == "number" && isFinite(
                                C
                              ))) {
                                const ie = {
                                  instancePath: t + "/contents/BYTES_PER_ELEMENT",
                                  schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/properties/BYTES_PER_ELEMENT/type",
                                  keyword: "type",
                                  params: {
                                    type: "number"
                                  },
                                  message: "must be number"
                                };
                                s === null ? s = [
                                  ie
                                ] : s.push(
                                  ie
                                ), r++;
                              }
                              var j = I === r;
                            } else
                              var j = !0;
                            if (j) {
                              if ($.buffer !== void 0) {
                                let C = $.buffer;
                                const I = r;
                                if (r === I)
                                  if (C && typeof C == "object" && !Array.isArray(
                                    C
                                  )) {
                                    let L;
                                    if (C.byteLength === void 0 && (L = "byteLength")) {
                                      const H = {
                                        instancePath: t + "/contents/buffer",
                                        schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/properties/buffer/required",
                                        keyword: "required",
                                        params: {
                                          missingProperty: L
                                        },
                                        message: "must have required property '" + L + "'"
                                      };
                                      s === null ? s = [
                                        H
                                      ] : s.push(
                                        H
                                      ), r++;
                                    } else {
                                      const H = r;
                                      for (const ee in C)
                                        if (ee !== "byteLength") {
                                          const V = {
                                            instancePath: t + "/contents/buffer",
                                            schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/properties/buffer/additionalProperties",
                                            keyword: "additionalProperties",
                                            params: {
                                              additionalProperty: ee
                                            },
                                            message: "must NOT have additional properties"
                                          };
                                          s === null ? s = [
                                            V
                                          ] : s.push(
                                            V
                                          ), r++;
                                          break;
                                        }
                                      if (H === r && C.byteLength !== void 0) {
                                        let ee = C.byteLength;
                                        if (!(typeof ee == "number" && isFinite(
                                          ee
                                        ))) {
                                          const V = {
                                            instancePath: t + "/contents/buffer/byteLength",
                                            schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/properties/buffer/properties/byteLength/type",
                                            keyword: "type",
                                            params: {
                                              type: "number"
                                            },
                                            message: "must be number"
                                          };
                                          s === null ? s = [
                                            V
                                          ] : s.push(
                                            V
                                          ), r++;
                                        }
                                      }
                                    }
                                  } else {
                                    const L = {
                                      instancePath: t + "/contents/buffer",
                                      schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/properties/buffer/type",
                                      keyword: "type",
                                      params: {
                                        type: "object"
                                      },
                                      message: "must be object"
                                    };
                                    s === null ? s = [
                                      L
                                    ] : s.push(
                                      L
                                    ), r++;
                                  }
                                var j = I === r;
                              } else
                                var j = !0;
                              if (j) {
                                if ($.byteLength !== void 0) {
                                  let C = $.byteLength;
                                  const I = r;
                                  if (!(typeof C == "number" && isFinite(
                                    C
                                  ))) {
                                    const L = {
                                      instancePath: t + "/contents/byteLength",
                                      schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/properties/byteLength/type",
                                      keyword: "type",
                                      params: {
                                        type: "number"
                                      },
                                      message: "must be number"
                                    };
                                    s === null ? s = [
                                      L
                                    ] : s.push(
                                      L
                                    ), r++;
                                  }
                                  var j = I === r;
                                } else
                                  var j = !0;
                                if (j) {
                                  if ($.byteOffset !== void 0) {
                                    let C = $.byteOffset;
                                    const I = r;
                                    if (!(typeof C == "number" && isFinite(
                                      C
                                    ))) {
                                      const L = {
                                        instancePath: t + "/contents/byteOffset",
                                        schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/properties/byteOffset/type",
                                        keyword: "type",
                                        params: {
                                          type: "number"
                                        },
                                        message: "must be number"
                                      };
                                      s === null ? s = [
                                        L
                                      ] : s.push(
                                        L
                                      ), r++;
                                    }
                                    var j = I === r;
                                  } else
                                    var j = !0;
                                  if (j)
                                    if ($.length !== void 0) {
                                      let C = $.length;
                                      const I = r;
                                      if (!(typeof C == "number" && isFinite(
                                        C
                                      ))) {
                                        const L = {
                                          instancePath: t + "/contents/length",
                                          schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/properties/length/type",
                                          keyword: "type",
                                          params: {
                                            type: "number"
                                          },
                                          message: "must be number"
                                        };
                                        s === null ? s = [
                                          L
                                        ] : s.push(
                                          L
                                        ), r++;
                                      }
                                      var j = I === r;
                                    } else
                                      var j = !0;
                                }
                              }
                            }
                          }
                        }
                      } else {
                        const F = {
                          instancePath: t + "/contents",
                          schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf/1/type",
                          keyword: "type",
                          params: { type: "object" },
                          message: "must be object"
                        };
                        s === null ? s = [F] : s.push(F), r++;
                      }
                    var q = O === r;
                    g = g || q;
                  }
                  if (g)
                    r = v, s !== null && (v ? s.length = v : s = null);
                  else {
                    const O = {
                      instancePath: t + "/contents",
                      schemaPath: "#/definitions/LiteralReference/properties/contents/anyOf",
                      keyword: "anyOf",
                      params: {},
                      message: "must match a schema in anyOf"
                    };
                    s === null ? s = [O] : s.push(O), r++;
                  }
                  var k = T === r;
                } else
                  var k = !0;
            }
          }
        }
      } else {
        const b = {
          instancePath: t,
          schemaPath: "#/definitions/LiteralReference/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object"
        };
        s === null ? s = [b] : s.push(b), r++;
      }
    var P = J === r;
    if (f = f || P, !f) {
      const b = r;
      if (r === r)
        if (e && typeof e == "object" && !Array.isArray(e)) {
          let T;
          if (e.resource === void 0 && (T = "resource") || e.slug === void 0 && (T = "slug")) {
            const v = {
              instancePath: t,
              schemaPath: "#/definitions/CoreThemeReference/required",
              keyword: "required",
              params: { missingProperty: T },
              message: "must have required property '" + T + "'"
            };
            s === null ? s = [v] : s.push(v), r++;
          } else {
            const v = r;
            for (const g in e)
              if (!(g === "resource" || g === "slug")) {
                const w = {
                  instancePath: t,
                  schemaPath: "#/definitions/CoreThemeReference/additionalProperties",
                  keyword: "additionalProperties",
                  params: { additionalProperty: g },
                  message: "must NOT have additional properties"
                };
                s === null ? s = [w] : s.push(w), r++;
                break;
              }
            if (v === r) {
              if (e.resource !== void 0) {
                let g = e.resource;
                const w = r;
                if (typeof g != "string") {
                  const M = {
                    instancePath: t + "/resource",
                    schemaPath: "#/definitions/CoreThemeReference/properties/resource/type",
                    keyword: "type",
                    params: { type: "string" },
                    message: "must be string"
                  };
                  s === null ? s = [M] : s.push(M), r++;
                }
                if (g !== "wordpress.org/themes") {
                  const M = {
                    instancePath: t + "/resource",
                    schemaPath: "#/definitions/CoreThemeReference/properties/resource/const",
                    keyword: "const",
                    params: {
                      allowedValue: "wordpress.org/themes"
                    },
                    message: "must be equal to constant"
                  };
                  s === null ? s = [M] : s.push(M), r++;
                }
                var W = w === r;
              } else
                var W = !0;
              if (W)
                if (e.slug !== void 0) {
                  const g = r;
                  if (typeof e.slug != "string") {
                    const M = {
                      instancePath: t + "/slug",
                      schemaPath: "#/definitions/CoreThemeReference/properties/slug/type",
                      keyword: "type",
                      params: { type: "string" },
                      message: "must be string"
                    };
                    s === null ? s = [M] : s.push(M), r++;
                  }
                  var W = g === r;
                } else
                  var W = !0;
            }
          }
        } else {
          const T = {
            instancePath: t,
            schemaPath: "#/definitions/CoreThemeReference/type",
            keyword: "type",
            params: { type: "object" },
            message: "must be object"
          };
          s === null ? s = [T] : s.push(T), r++;
        }
      var P = b === r;
      if (f = f || P, !f) {
        const T = r;
        if (r === r)
          if (e && typeof e == "object" && !Array.isArray(e)) {
            let w;
            if (e.resource === void 0 && (w = "resource") || e.slug === void 0 && (w = "slug")) {
              const M = {
                instancePath: t,
                schemaPath: "#/definitions/CorePluginReference/required",
                keyword: "required",
                params: { missingProperty: w },
                message: "must have required property '" + w + "'"
              };
              s === null ? s = [M] : s.push(M), r++;
            } else {
              const M = r;
              for (const O in e)
                if (!(O === "resource" || O === "slug")) {
                  const B = {
                    instancePath: t,
                    schemaPath: "#/definitions/CorePluginReference/additionalProperties",
                    keyword: "additionalProperties",
                    params: { additionalProperty: O },
                    message: "must NOT have additional properties"
                  };
                  s === null ? s = [B] : s.push(B), r++;
                  break;
                }
              if (M === r) {
                if (e.resource !== void 0) {
                  let O = e.resource;
                  const B = r;
                  if (typeof O != "string") {
                    const F = {
                      instancePath: t + "/resource",
                      schemaPath: "#/definitions/CorePluginReference/properties/resource/type",
                      keyword: "type",
                      params: { type: "string" },
                      message: "must be string"
                    };
                    s === null ? s = [F] : s.push(F), r++;
                  }
                  if (O !== "wordpress.org/plugins") {
                    const F = {
                      instancePath: t + "/resource",
                      schemaPath: "#/definitions/CorePluginReference/properties/resource/const",
                      keyword: "const",
                      params: {
                        allowedValue: "wordpress.org/plugins"
                      },
                      message: "must be equal to constant"
                    };
                    s === null ? s = [F] : s.push(F), r++;
                  }
                  var X = B === r;
                } else
                  var X = !0;
                if (X)
                  if (e.slug !== void 0) {
                    const O = r;
                    if (typeof e.slug != "string") {
                      const F = {
                        instancePath: t + "/slug",
                        schemaPath: "#/definitions/CorePluginReference/properties/slug/type",
                        keyword: "type",
                        params: { type: "string" },
                        message: "must be string"
                      };
                      s === null ? s = [F] : s.push(F), r++;
                    }
                    var X = O === r;
                  } else
                    var X = !0;
              }
            }
          } else {
            const w = {
              instancePath: t,
              schemaPath: "#/definitions/CorePluginReference/type",
              keyword: "type",
              params: { type: "object" },
              message: "must be object"
            };
            s === null ? s = [w] : s.push(w), r++;
          }
        var P = T === r;
        if (f = f || P, !f) {
          const w = r;
          if (r === r)
            if (e && typeof e == "object" && !Array.isArray(e)) {
              let B;
              if (e.resource === void 0 && (B = "resource") || e.url === void 0 && (B = "url")) {
                const F = {
                  instancePath: t,
                  schemaPath: "#/definitions/UrlReference/required",
                  keyword: "required",
                  params: { missingProperty: B },
                  message: "must have required property '" + B + "'"
                };
                s === null ? s = [F] : s.push(F), r++;
              } else {
                const F = r;
                for (const x in e)
                  if (!(x === "resource" || x === "url" || x === "caption")) {
                    const C = {
                      instancePath: t,
                      schemaPath: "#/definitions/UrlReference/additionalProperties",
                      keyword: "additionalProperties",
                      params: {
                        additionalProperty: x
                      },
                      message: "must NOT have additional properties"
                    };
                    s === null ? s = [C] : s.push(C), r++;
                    break;
                  }
                if (F === r) {
                  if (e.resource !== void 0) {
                    let x = e.resource;
                    const C = r;
                    if (typeof x != "string") {
                      const I = {
                        instancePath: t + "/resource",
                        schemaPath: "#/definitions/UrlReference/properties/resource/type",
                        keyword: "type",
                        params: { type: "string" },
                        message: "must be string"
                      };
                      s === null ? s = [I] : s.push(I), r++;
                    }
                    if (x !== "url") {
                      const I = {
                        instancePath: t + "/resource",
                        schemaPath: "#/definitions/UrlReference/properties/resource/const",
                        keyword: "const",
                        params: { allowedValue: "url" },
                        message: "must be equal to constant"
                      };
                      s === null ? s = [I] : s.push(I), r++;
                    }
                    var E = C === r;
                  } else
                    var E = !0;
                  if (E) {
                    if (e.url !== void 0) {
                      const x = r;
                      if (typeof e.url != "string") {
                        const I = {
                          instancePath: t + "/url",
                          schemaPath: "#/definitions/UrlReference/properties/url/type",
                          keyword: "type",
                          params: { type: "string" },
                          message: "must be string"
                        };
                        s === null ? s = [I] : s.push(I), r++;
                      }
                      var E = x === r;
                    } else
                      var E = !0;
                    if (E)
                      if (e.caption !== void 0) {
                        const x = r;
                        if (typeof e.caption != "string") {
                          const I = {
                            instancePath: t + "/caption",
                            schemaPath: "#/definitions/UrlReference/properties/caption/type",
                            keyword: "type",
                            params: {
                              type: "string"
                            },
                            message: "must be string"
                          };
                          s === null ? s = [I] : s.push(I), r++;
                        }
                        var E = x === r;
                      } else
                        var E = !0;
                  }
                }
              }
            } else {
              const B = {
                instancePath: t,
                schemaPath: "#/definitions/UrlReference/type",
                keyword: "type",
                params: { type: "object" },
                message: "must be object"
              };
              s === null ? s = [B] : s.push(B), r++;
            }
          var P = w === r;
          if (f = f || P, !f) {
            const B = r;
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let C;
                if (e.resource === void 0 && (C = "resource") || e.path === void 0 && (C = "path")) {
                  const I = {
                    instancePath: t,
                    schemaPath: "#/definitions/BundledReference/required",
                    keyword: "required",
                    params: { missingProperty: C },
                    message: "must have required property '" + C + "'"
                  };
                  s === null ? s = [I] : s.push(I), r++;
                } else {
                  const I = r;
                  for (const ie in e)
                    if (!(ie === "resource" || ie === "path")) {
                      const L = {
                        instancePath: t,
                        schemaPath: "#/definitions/BundledReference/additionalProperties",
                        keyword: "additionalProperties",
                        params: {
                          additionalProperty: ie
                        },
                        message: "must NOT have additional properties"
                      };
                      s === null ? s = [L] : s.push(L), r++;
                      break;
                    }
                  if (I === r) {
                    if (e.resource !== void 0) {
                      let ie = e.resource;
                      const L = r;
                      if (typeof ie != "string") {
                        const H = {
                          instancePath: t + "/resource",
                          schemaPath: "#/definitions/BundledReference/properties/resource/type",
                          keyword: "type",
                          params: { type: "string" },
                          message: "must be string"
                        };
                        s === null ? s = [H] : s.push(H), r++;
                      }
                      if (ie !== "bundled") {
                        const H = {
                          instancePath: t + "/resource",
                          schemaPath: "#/definitions/BundledReference/properties/resource/const",
                          keyword: "const",
                          params: {
                            allowedValue: "bundled"
                          },
                          message: "must be equal to constant"
                        };
                        s === null ? s = [H] : s.push(H), r++;
                      }
                      var N = L === r;
                    } else
                      var N = !0;
                    if (N)
                      if (e.path !== void 0) {
                        const ie = r;
                        if (typeof e.path != "string") {
                          const H = {
                            instancePath: t + "/path",
                            schemaPath: "#/definitions/BundledReference/properties/path/type",
                            keyword: "type",
                            params: {
                              type: "string"
                            },
                            message: "must be string"
                          };
                          s === null ? s = [H] : s.push(H), r++;
                        }
                        var N = ie === r;
                      } else
                        var N = !0;
                  }
                }
              } else {
                const C = {
                  instancePath: t,
                  schemaPath: "#/definitions/BundledReference/type",
                  keyword: "type",
                  params: { type: "object" },
                  message: "must be object"
                };
                s === null ? s = [C] : s.push(C), r++;
              }
            var P = B === r;
            if (f = f || P, !f) {
              const C = r;
              ke(e, {
                instancePath: t,
                parentData: o,
                parentDataProperty: n,
                rootData: l
              }) || (s = s === null ? ke.errors : s.concat(ke.errors), r = s.length);
              var P = C === r;
              f = f || P;
            }
          }
        }
      }
    }
  }
  if (f)
    r = u, s !== null && (u ? s.length = u : s = null);
  else {
    const J = {
      instancePath: t,
      schemaPath: "#/anyOf",
      keyword: "anyOf",
      params: {},
      message: "must match a schema in anyOf"
    };
    return s === null ? s = [J] : s.push(J), r++, re.errors = s, !1;
  }
  return re.errors = s, r === 0;
}
const ze = {
  oneOf: [
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "activatePlugin" },
        pluginPath: {
          type: "string",
          description: "Path to the plugin directory as absolute path (/wordpress/wp-content/plugins/plugin-name); or the plugin entry file relative to the plugins directory (plugin-name/plugin-name.php)."
        },
        pluginName: {
          type: "string",
          description: "Optional. Plugin name to display in the progress bar."
        }
      },
      required: ["pluginPath", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "activateTheme" },
        themeFolderName: {
          type: "string",
          description: "The name of the theme folder inside wp-content/themes/"
        }
      },
      required: ["step", "themeFolderName"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "cp" },
        fromPath: { type: "string", description: "Source path" },
        toPath: { type: "string", description: "Target path" }
      },
      required: ["fromPath", "step", "toPath"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "defineWpConfigConsts" },
        consts: {
          type: "object",
          additionalProperties: {},
          description: "The constants to define"
        },
        method: {
          type: "string",
          enum: ["rewrite-wp-config", "define-before-run"],
          description: `The method of defining the constants in wp-config.php. Possible values are:

- rewrite-wp-config: Default. Rewrites the wp-config.php file to                      explicitly call define() with the requested                      name and value. This method alters the file                      on the disk, but it doesn't conflict with                      existing define() calls in wp-config.php.

- define-before-run: Defines the constant before running the requested                      script. It doesn't alter any files on the disk, but                      constants defined this way may conflict with existing                      define() calls in wp-config.php.`
        },
        virtualize: {
          type: "boolean",
          deprecated: `This option is noop and will be removed in a future version.
This option is only kept in here to avoid breaking Blueprint schema validation
for existing apps using this option.`
        }
      },
      required: ["consts", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "defineSiteUrl" },
        siteUrl: { type: "string", description: "The URL" }
      },
      required: ["siteUrl", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "enableMultisite" },
        wpCliPath: { type: "string", description: "wp-cli.phar path" }
      },
      required: ["step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "importWxr" },
        file: {
          $ref: "#/definitions/FileReference",
          description: "The file to import"
        },
        fetchAttachments: {
          type: "boolean",
          description: "Whether to fetch and import attachment files referenced by the WXR file.",
          default: !0
        },
        rewriteUrls: {
          type: "boolean",
          description: "Whether to rewrite imported URLs to the current site URL.",
          default: !0
        },
        urlMapping: {
          type: "object",
          additionalProperties: { type: "string" },
          description: "Explicit URL replacements to apply when URL rewriting is enabled."
        },
        importComments: {
          type: "boolean",
          description: "Whether to import comments from the WXR file.",
          default: !0
        },
        defaultAuthorUsername: {
          type: "string",
          description: "The fallback local user for imported authors that cannot be mapped.",
          default: "admin"
        },
        authorsMode: {
          type: "string",
          enum: ["create", "default-author", "map"],
          description: "How to assign imported WXR authors to local WordPress users.",
          default: "default-author"
        },
        authorsMap: {
          type: "object",
          additionalProperties: { type: "string" },
          description: "Remote WXR author usernames keyed to existing local usernames."
        },
        importUsers: {
          type: "boolean",
          description: "Whether to create local users for imported WXR authors.",
          default: !1
        },
        importer: {
          type: "string",
          enum: ["data-liberation", "default"],
          description: "The importer to use. Possible values:\n\n- `default`: The importer from https://github.com/humanmade/WordPress-Importer\n- `data-liberation`: The experimental Data Liberation WXR importer developed at                      https://github.com/WordPress/wordpress-playground/issues/1894\n\nThis option is deprecated. The syntax will not be removed, but once the Data Liberation importer matures, it will become the only supported importer and the `importer` option will be ignored.",
          deprecated: !0
        }
      },
      required: ["file", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: {
          type: "string",
          const: "importThemeStarterContent",
          description: "The step identifier."
        },
        themeSlug: {
          type: "string",
          description: "The slug of an installed theme to import content from. Defaults to the active theme."
        }
      },
      required: ["step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "importWordPressFiles" },
        wordPressFilesZip: {
          $ref: "#/definitions/FileReference",
          description: "The zip file containing the top-level WordPress files and directories."
        },
        pathInZip: {
          type: "string",
          description: "The path inside the zip file where the WordPress files are."
        }
      },
      required: ["step", "wordPressFilesZip"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        ifAlreadyInstalled: {
          type: "string",
          enum: ["overwrite", "skip", "error"],
          description: "What to do if the asset already exists."
        },
        step: {
          type: "string",
          const: "installPlugin",
          description: "The step identifier."
        },
        pluginData: {
          anyOf: [
            { $ref: "#/definitions/FileReference" },
            { $ref: "#/definitions/DirectoryReference" }
          ],
          description: "The plugin files to install. It can be a plugin zip file, a single PHP file, or a directory containing all the plugin files at its root."
        },
        pluginZipFile: {
          $ref: "#/definitions/FileReference",
          deprecated: ". Use 'pluginData' instead."
        },
        options: {
          $ref: "#/definitions/InstallPluginOptions",
          description: "Optional installation options."
        }
      },
      required: ["pluginData", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        ifAlreadyInstalled: {
          type: "string",
          enum: ["overwrite", "skip", "error"],
          description: "What to do if the asset already exists."
        },
        step: {
          type: "string",
          const: "installTheme",
          description: "The step identifier."
        },
        themeData: {
          anyOf: [
            { $ref: "#/definitions/FileReference" },
            { $ref: "#/definitions/DirectoryReference" }
          ],
          description: "The theme files to install. It can be either a theme zip file, or a directory containing all the theme files at its root."
        },
        themeZipFile: {
          $ref: "#/definitions/FileReference",
          deprecated: ". Use 'themeData' instead."
        },
        options: {
          $ref: "#/definitions/InstallThemeOptions",
          description: "Optional installation options."
        }
      },
      required: ["step", "themeData"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "login" },
        username: {
          type: "string",
          description: "The user to log in as. Defaults to 'admin'."
        },
        password: {
          type: "string",
          deprecated: `The password field is deprecated and will be removed in a future version.
Only the username field is required for user authentication.`
        }
      },
      required: ["step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "mkdir" },
        path: {
          type: "string",
          description: "The path of the directory you want to create"
        }
      },
      required: ["path", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "mv" },
        fromPath: { type: "string", description: "Source path" },
        toPath: { type: "string", description: "Target path" }
      },
      required: ["fromPath", "step", "toPath"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "resetData" },
        contentTypes: {
          type: "array",
          items: {
            type: "string",
            enum: ["posts", "pages", "comments"]
          },
          description: "Content types to remove. When omitted, all posts, pages, custom post types, and comments are removed."
        }
      },
      required: ["step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "request" },
        request: {
          $ref: "#/definitions/PHPRequest",
          description: "Request details (See /wordpress-playground/api/universal/interface/PHPRequest)"
        }
      },
      required: ["request", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "rm" },
        path: { type: "string", description: "The path to remove" }
      },
      required: ["path", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "rmdir" },
        path: { type: "string", description: "The path to remove" }
      },
      required: ["path", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: {
          type: "string",
          const: "runPHP",
          description: "The step identifier."
        },
        code: {
          anyOf: [
            { type: "string" },
            {
              type: "object",
              properties: {
                filename: {
                  type: "string",
                  description: "This property is ignored during Blueprint v1 execution but exists so the same runPHP step structure can be used for Blueprints v1 and v2."
                },
                content: { type: "string" }
              },
              required: ["filename", "content"],
              additionalProperties: !1
            }
          ],
          description: "The PHP code to run."
        }
      },
      required: ["code", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "runPHPWithOptions" },
        options: {
          $ref: "#/definitions/PHPRunOptions",
          description: "Run options (See /wordpress-playground/api/universal/interface/PHPRunOptions/))"
        }
      },
      required: ["options", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "runWpInstallationWizard" },
        options: { $ref: "#/definitions/WordPressInstallationOptions" }
      },
      required: ["options", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: {
          type: "string",
          const: "runSql",
          description: "The step identifier."
        },
        sql: {
          $ref: "#/definitions/FileReference",
          description: "The SQL to run. Each non-empty line must contain a valid SQL query."
        }
      },
      required: ["sql", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: {
          type: "string",
          const: "setSiteOptions",
          description: 'The name of the step. Must be "setSiteOptions".'
        },
        options: {
          type: "object",
          additionalProperties: {},
          description: "The options to set on the site."
        }
      },
      required: ["options", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "unzip" },
        zipFile: {
          $ref: "#/definitions/FileReference",
          description: "The zip file to extract"
        },
        zipPath: {
          type: "string",
          description: "The path of the zip file to extract",
          deprecated: "Use zipFile instead."
        },
        extractToPath: {
          type: "string",
          description: "The path to extract the zip file to"
        }
      },
      required: ["extractToPath", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "updateUserMeta" },
        meta: {
          type: "object",
          additionalProperties: {},
          description: 'An object of user meta values to set, e.g. { "first_name": "John" }'
        },
        userId: { type: "number", description: "User ID" }
      },
      required: ["meta", "step", "userId"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "writeFile" },
        path: {
          type: "string",
          description: "The path of the file to write to"
        },
        data: {
          anyOf: [
            { $ref: "#/definitions/FileReference" },
            { type: "string" },
            {
              type: "object",
              properties: {
                BYTES_PER_ELEMENT: { type: "number" },
                buffer: {
                  type: "object",
                  properties: {
                    byteLength: { type: "number" }
                  },
                  required: ["byteLength"],
                  additionalProperties: !1
                },
                byteLength: { type: "number" },
                byteOffset: { type: "number" },
                length: { type: "number" }
              },
              required: [
                "BYTES_PER_ELEMENT",
                "buffer",
                "byteLength",
                "byteOffset",
                "length"
              ],
              additionalProperties: { type: "number" }
            }
          ],
          description: "The data to write"
        }
      },
      required: ["data", "path", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "writeFiles" },
        writeToPath: {
          type: "string",
          description: "The path of the file to write to"
        },
        filesTree: {
          anyOf: [
            { $ref: "#/definitions/DirectoryReference" },
            {
              type: "object",
              additionalProperties: !1,
              properties: {
                resource: {
                  type: "string",
                  const: "literal:directory"
                },
                files: { $ref: "#/definitions/FileTree" },
                name: { type: "string" }
              },
              required: ["files", "name"]
            }
          ],
          description: "The 'filesTree' defines the directory structure. Inline directories can provide 'name' and 'files' without a 'resource' property. Explicit 'literal:directory' and 'git:directory' resources are also supported. The 'name' represents the root directory, while 'files' maps file paths to contents or nested subdirectories."
        }
      },
      required: ["filesTree", "step", "writeToPath"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: {
          type: "string",
          const: "wp-cli",
          description: "The step identifier."
        },
        command: {
          anyOf: [
            { type: "string" },
            { type: "array", items: { type: "string" } }
          ],
          description: "The WP CLI command to run."
        },
        wpCliPath: { type: "string", description: "wp-cli.phar path" }
      },
      required: ["command", "step"]
    },
    {
      type: "object",
      additionalProperties: !1,
      properties: {
        progress: {
          type: "object",
          properties: {
            weight: { type: "number" },
            caption: { type: "string" }
          },
          additionalProperties: !1
        },
        step: { type: "string", const: "setSiteLanguage" },
        language: {
          type: "string",
          description: "The language to set, e.g. 'en_US'"
        }
      },
      required: ["language", "step"]
    }
  ]
}, Mi = {
  properties: {
    onError: {
      enum: ["skip-plugin", "throw"]
    }
  }
}, Vi = {
  properties: {
    onError: {
      enum: ["skip-theme", "throw"]
    }
  }
}, Ut = {
  enum: ["GET", "POST", "HEAD", "OPTIONS", "PATCH", "PUT", "DELETE"]
};
function Pe(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  if (r === 0)
    if (e && typeof e == "object" && !Array.isArray(e)) {
      let W;
      if (e.url === void 0 && (W = "url"))
        return Pe.errors = [
          {
            instancePath: t,
            schemaPath: "#/required",
            keyword: "required",
            params: { missingProperty: W },
            message: "must have required property '" + W + "'"
          }
        ], !1;
      {
        const X = r;
        for (const E in e)
          if (!(E === "method" || E === "url" || E === "headers" || E === "body"))
            return Pe.errors = [
              {
                instancePath: t,
                schemaPath: "#/additionalProperties",
                keyword: "additionalProperties",
                params: { additionalProperty: E },
                message: "must NOT have additional properties"
              }
            ], !1;
        if (X === r) {
          if (e.method !== void 0) {
            let E = e.method;
            const N = r;
            if (typeof E != "string")
              return Pe.errors = [
                {
                  instancePath: t + "/method",
                  schemaPath: "#/definitions/HTTPMethod/type",
                  keyword: "type",
                  params: { type: "string" },
                  message: "must be string"
                }
              ], !1;
            if (!(E === "GET" || E === "POST" || E === "HEAD" || E === "OPTIONS" || E === "PATCH" || E === "PUT" || E === "DELETE"))
              return Pe.errors = [
                {
                  instancePath: t + "/method",
                  schemaPath: "#/definitions/HTTPMethod/enum",
                  keyword: "enum",
                  params: { allowedValues: Ut.enum },
                  message: "must be equal to one of the allowed values"
                }
              ], !1;
            var u = N === r;
          } else
            var u = !0;
          if (u) {
            if (e.url !== void 0) {
              const E = r;
              if (typeof e.url != "string")
                return Pe.errors = [
                  {
                    instancePath: t + "/url",
                    schemaPath: "#/properties/url/type",
                    keyword: "type",
                    params: { type: "string" },
                    message: "must be string"
                  }
                ], !1;
              var u = E === r;
            } else
              var u = !0;
            if (u) {
              if (e.headers !== void 0) {
                let E = e.headers;
                const N = r;
                if (r === r)
                  if (E && typeof E == "object" && !Array.isArray(E))
                    for (const Q in E) {
                      const b = r;
                      if (typeof E[Q] != "string")
                        return Pe.errors = [
                          {
                            instancePath: t + "/headers/" + Q.replace(
                              /~/g,
                              "~0"
                            ).replace(
                              /\//g,
                              "~1"
                            ),
                            schemaPath: "#/definitions/PHPRequestHeaders/additionalProperties/type",
                            keyword: "type",
                            params: {
                              type: "string"
                            },
                            message: "must be string"
                          }
                        ], !1;
                      var f = b === r;
                      if (!f)
                        break;
                    }
                  else
                    return Pe.errors = [
                      {
                        instancePath: t + "/headers",
                        schemaPath: "#/definitions/PHPRequestHeaders/type",
                        keyword: "type",
                        params: { type: "object" },
                        message: "must be object"
                      }
                    ], !1;
                var u = N === r;
              } else
                var u = !0;
              if (u)
                if (e.body !== void 0) {
                  let E = e.body;
                  const N = r, J = r;
                  let K = !1;
                  const Q = r;
                  if (typeof E != "string") {
                    const S = {
                      instancePath: t + "/body",
                      schemaPath: "#/properties/body/anyOf/0/type",
                      keyword: "type",
                      params: { type: "string" },
                      message: "must be string"
                    };
                    s === null ? s = [S] : s.push(S), r++;
                  }
                  var h = Q === r;
                  if (K = K || h, !K) {
                    const S = r;
                    if (r === S)
                      if (E && typeof E == "object" && !Array.isArray(E)) {
                        let T;
                        if (E.BYTES_PER_ELEMENT === void 0 && (T = "BYTES_PER_ELEMENT") || E.buffer === void 0 && (T = "buffer") || E.byteLength === void 0 && (T = "byteLength") || E.byteOffset === void 0 && (T = "byteOffset") || E.length === void 0 && (T = "length")) {
                          const v = {
                            instancePath: t + "/body",
                            schemaPath: "#/properties/body/anyOf/1/required",
                            keyword: "required",
                            params: {
                              missingProperty: T
                            },
                            message: "must have required property '" + T + "'"
                          };
                          s === null ? s = [v] : s.push(v), r++;
                        } else {
                          const v = r;
                          for (const g in E)
                            if (!(g === "BYTES_PER_ELEMENT" || g === "buffer" || g === "byteLength" || g === "byteOffset" || g === "length")) {
                              let w = E[g];
                              const M = r;
                              if (!(typeof w == "number" && isFinite(
                                w
                              ))) {
                                const O = {
                                  instancePath: t + "/body/" + g.replace(
                                    /~/g,
                                    "~0"
                                  ).replace(
                                    /\//g,
                                    "~1"
                                  ),
                                  schemaPath: "#/properties/body/anyOf/1/additionalProperties/type",
                                  keyword: "type",
                                  params: {
                                    type: "number"
                                  },
                                  message: "must be number"
                                };
                                s === null ? s = [
                                  O
                                ] : s.push(
                                  O
                                ), r++;
                              }
                              var _ = M === r;
                              if (!_)
                                break;
                            }
                          if (v === r) {
                            if (E.BYTES_PER_ELEMENT !== void 0) {
                              let g = E.BYTES_PER_ELEMENT;
                              const w = r;
                              if (!(typeof g == "number" && isFinite(
                                g
                              ))) {
                                const M = {
                                  instancePath: t + "/body/BYTES_PER_ELEMENT",
                                  schemaPath: "#/properties/body/anyOf/1/properties/BYTES_PER_ELEMENT/type",
                                  keyword: "type",
                                  params: {
                                    type: "number"
                                  },
                                  message: "must be number"
                                };
                                s === null ? s = [
                                  M
                                ] : s.push(
                                  M
                                ), r++;
                              }
                              var y = w === r;
                            } else
                              var y = !0;
                            if (y) {
                              if (E.buffer !== void 0) {
                                let g = E.buffer;
                                const w = r;
                                if (r === w)
                                  if (g && typeof g == "object" && !Array.isArray(
                                    g
                                  )) {
                                    let O;
                                    if (g.byteLength === void 0 && (O = "byteLength")) {
                                      const B = {
                                        instancePath: t + "/body/buffer",
                                        schemaPath: "#/properties/body/anyOf/1/properties/buffer/required",
                                        keyword: "required",
                                        params: {
                                          missingProperty: O
                                        },
                                        message: "must have required property '" + O + "'"
                                      };
                                      s === null ? s = [
                                        B
                                      ] : s.push(
                                        B
                                      ), r++;
                                    } else {
                                      const B = r;
                                      for (const F in g)
                                        if (F !== "byteLength") {
                                          const x = {
                                            instancePath: t + "/body/buffer",
                                            schemaPath: "#/properties/body/anyOf/1/properties/buffer/additionalProperties",
                                            keyword: "additionalProperties",
                                            params: {
                                              additionalProperty: F
                                            },
                                            message: "must NOT have additional properties"
                                          };
                                          s === null ? s = [
                                            x
                                          ] : s.push(
                                            x
                                          ), r++;
                                          break;
                                        }
                                      if (B === r && g.byteLength !== void 0) {
                                        let F = g.byteLength;
                                        if (!(typeof F == "number" && isFinite(
                                          F
                                        ))) {
                                          const x = {
                                            instancePath: t + "/body/buffer/byteLength",
                                            schemaPath: "#/properties/body/anyOf/1/properties/buffer/properties/byteLength/type",
                                            keyword: "type",
                                            params: {
                                              type: "number"
                                            },
                                            message: "must be number"
                                          };
                                          s === null ? s = [
                                            x
                                          ] : s.push(
                                            x
                                          ), r++;
                                        }
                                      }
                                    }
                                  } else {
                                    const O = {
                                      instancePath: t + "/body/buffer",
                                      schemaPath: "#/properties/body/anyOf/1/properties/buffer/type",
                                      keyword: "type",
                                      params: {
                                        type: "object"
                                      },
                                      message: "must be object"
                                    };
                                    s === null ? s = [
                                      O
                                    ] : s.push(
                                      O
                                    ), r++;
                                  }
                                var y = w === r;
                              } else
                                var y = !0;
                              if (y) {
                                if (E.byteLength !== void 0) {
                                  let g = E.byteLength;
                                  const w = r;
                                  if (!(typeof g == "number" && isFinite(
                                    g
                                  ))) {
                                    const O = {
                                      instancePath: t + "/body/byteLength",
                                      schemaPath: "#/properties/body/anyOf/1/properties/byteLength/type",
                                      keyword: "type",
                                      params: {
                                        type: "number"
                                      },
                                      message: "must be number"
                                    };
                                    s === null ? s = [
                                      O
                                    ] : s.push(
                                      O
                                    ), r++;
                                  }
                                  var y = w === r;
                                } else
                                  var y = !0;
                                if (y) {
                                  if (E.byteOffset !== void 0) {
                                    let g = E.byteOffset;
                                    const w = r;
                                    if (!(typeof g == "number" && isFinite(
                                      g
                                    ))) {
                                      const O = {
                                        instancePath: t + "/body/byteOffset",
                                        schemaPath: "#/properties/body/anyOf/1/properties/byteOffset/type",
                                        keyword: "type",
                                        params: {
                                          type: "number"
                                        },
                                        message: "must be number"
                                      };
                                      s === null ? s = [
                                        O
                                      ] : s.push(
                                        O
                                      ), r++;
                                    }
                                    var y = w === r;
                                  } else
                                    var y = !0;
                                  if (y)
                                    if (E.length !== void 0) {
                                      let g = E.length;
                                      const w = r;
                                      if (!(typeof g == "number" && isFinite(
                                        g
                                      ))) {
                                        const O = {
                                          instancePath: t + "/body/length",
                                          schemaPath: "#/properties/body/anyOf/1/properties/length/type",
                                          keyword: "type",
                                          params: {
                                            type: "number"
                                          },
                                          message: "must be number"
                                        };
                                        s === null ? s = [
                                          O
                                        ] : s.push(
                                          O
                                        ), r++;
                                      }
                                      var y = w === r;
                                    } else
                                      var y = !0;
                                }
                              }
                            }
                          }
                        }
                      } else {
                        const T = {
                          instancePath: t + "/body",
                          schemaPath: "#/properties/body/anyOf/1/type",
                          keyword: "type",
                          params: { type: "object" },
                          message: "must be object"
                        };
                        s === null ? s = [T] : s.push(T), r++;
                      }
                    var h = S === r;
                    if (K = K || h, !K) {
                      const T = r;
                      if (r === T)
                        if (E && typeof E == "object" && !Array.isArray(E))
                          for (const g in E) {
                            let w = E[g];
                            const M = r, O = r;
                            let B = !1;
                            const F = r;
                            if (typeof w != "string") {
                              const x = {
                                instancePath: t + "/body/" + g.replace(
                                  /~/g,
                                  "~0"
                                ).replace(
                                  /\//g,
                                  "~1"
                                ),
                                schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/0/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              };
                              s === null ? s = [
                                x
                              ] : s.push(
                                x
                              ), r++;
                            }
                            var P = F === r;
                            if (B = B || P, !B) {
                              const x = r;
                              if (r === x)
                                if (w && typeof w == "object" && !Array.isArray(
                                  w
                                )) {
                                  let I;
                                  if (w.BYTES_PER_ELEMENT === void 0 && (I = "BYTES_PER_ELEMENT") || w.buffer === void 0 && (I = "buffer") || w.byteLength === void 0 && (I = "byteLength") || w.byteOffset === void 0 && (I = "byteOffset") || w.length === void 0 && (I = "length")) {
                                    const ie = {
                                      instancePath: t + "/body/" + g.replace(
                                        /~/g,
                                        "~0"
                                      ).replace(
                                        /\//g,
                                        "~1"
                                      ),
                                      schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/required",
                                      keyword: "required",
                                      params: {
                                        missingProperty: I
                                      },
                                      message: "must have required property '" + I + "'"
                                    };
                                    s === null ? s = [
                                      ie
                                    ] : s.push(
                                      ie
                                    ), r++;
                                  } else {
                                    const ie = r;
                                    for (const L in w)
                                      if (!(L === "BYTES_PER_ELEMENT" || L === "buffer" || L === "byteLength" || L === "byteOffset" || L === "length")) {
                                        let H = w[L];
                                        const ee = r;
                                        if (!(typeof H == "number" && isFinite(
                                          H
                                        ))) {
                                          const V = {
                                            instancePath: t + "/body/" + g.replace(
                                              /~/g,
                                              "~0"
                                            ).replace(
                                              /\//g,
                                              "~1"
                                            ) + "/" + L.replace(
                                              /~/g,
                                              "~0"
                                            ).replace(
                                              /\//g,
                                              "~1"
                                            ),
                                            schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/additionalProperties/type",
                                            keyword: "type",
                                            params: {
                                              type: "number"
                                            },
                                            message: "must be number"
                                          };
                                          s === null ? s = [
                                            V
                                          ] : s.push(
                                            V
                                          ), r++;
                                        }
                                        var k = ee === r;
                                        if (!k)
                                          break;
                                      }
                                    if (ie === r) {
                                      if (w.BYTES_PER_ELEMENT !== void 0) {
                                        let L = w.BYTES_PER_ELEMENT;
                                        const H = r;
                                        if (!(typeof L == "number" && isFinite(
                                          L
                                        ))) {
                                          const ee = {
                                            instancePath: t + "/body/" + g.replace(
                                              /~/g,
                                              "~0"
                                            ).replace(
                                              /\//g,
                                              "~1"
                                            ) + "/BYTES_PER_ELEMENT",
                                            schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/properties/BYTES_PER_ELEMENT/type",
                                            keyword: "type",
                                            params: {
                                              type: "number"
                                            },
                                            message: "must be number"
                                          };
                                          s === null ? s = [
                                            ee
                                          ] : s.push(
                                            ee
                                          ), r++;
                                        }
                                        var q = H === r;
                                      } else
                                        var q = !0;
                                      if (q) {
                                        if (w.buffer !== void 0) {
                                          let L = w.buffer;
                                          const H = r;
                                          if (r === H)
                                            if (L && typeof L == "object" && !Array.isArray(
                                              L
                                            )) {
                                              let V;
                                              if (L.byteLength === void 0 && (V = "byteLength")) {
                                                const le = {
                                                  instancePath: t + "/body/" + g.replace(
                                                    /~/g,
                                                    "~0"
                                                  ).replace(
                                                    /\//g,
                                                    "~1"
                                                  ) + "/buffer",
                                                  schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/properties/buffer/required",
                                                  keyword: "required",
                                                  params: {
                                                    missingProperty: V
                                                  },
                                                  message: "must have required property '" + V + "'"
                                                };
                                                s === null ? s = [
                                                  le
                                                ] : s.push(
                                                  le
                                                ), r++;
                                              } else {
                                                const le = r;
                                                for (const fe in L)
                                                  if (fe !== "byteLength") {
                                                    const _e = {
                                                      instancePath: t + "/body/" + g.replace(
                                                        /~/g,
                                                        "~0"
                                                      ).replace(
                                                        /\//g,
                                                        "~1"
                                                      ) + "/buffer",
                                                      schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/properties/buffer/additionalProperties",
                                                      keyword: "additionalProperties",
                                                      params: {
                                                        additionalProperty: fe
                                                      },
                                                      message: "must NOT have additional properties"
                                                    };
                                                    s === null ? s = [
                                                      _e
                                                    ] : s.push(
                                                      _e
                                                    ), r++;
                                                    break;
                                                  }
                                                if (le === r && L.byteLength !== void 0) {
                                                  let fe = L.byteLength;
                                                  if (!(typeof fe == "number" && isFinite(
                                                    fe
                                                  ))) {
                                                    const _e = {
                                                      instancePath: t + "/body/" + g.replace(
                                                        /~/g,
                                                        "~0"
                                                      ).replace(
                                                        /\//g,
                                                        "~1"
                                                      ) + "/buffer/byteLength",
                                                      schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/properties/buffer/properties/byteLength/type",
                                                      keyword: "type",
                                                      params: {
                                                        type: "number"
                                                      },
                                                      message: "must be number"
                                                    };
                                                    s === null ? s = [
                                                      _e
                                                    ] : s.push(
                                                      _e
                                                    ), r++;
                                                  }
                                                }
                                              }
                                            } else {
                                              const V = {
                                                instancePath: t + "/body/" + g.replace(
                                                  /~/g,
                                                  "~0"
                                                ).replace(
                                                  /\//g,
                                                  "~1"
                                                ) + "/buffer",
                                                schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/properties/buffer/type",
                                                keyword: "type",
                                                params: {
                                                  type: "object"
                                                },
                                                message: "must be object"
                                              };
                                              s === null ? s = [
                                                V
                                              ] : s.push(
                                                V
                                              ), r++;
                                            }
                                          var q = H === r;
                                        } else
                                          var q = !0;
                                        if (q) {
                                          if (w.byteLength !== void 0) {
                                            let L = w.byteLength;
                                            const H = r;
                                            if (!(typeof L == "number" && isFinite(
                                              L
                                            ))) {
                                              const V = {
                                                instancePath: t + "/body/" + g.replace(
                                                  /~/g,
                                                  "~0"
                                                ).replace(
                                                  /\//g,
                                                  "~1"
                                                ) + "/byteLength",
                                                schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/properties/byteLength/type",
                                                keyword: "type",
                                                params: {
                                                  type: "number"
                                                },
                                                message: "must be number"
                                              };
                                              s === null ? s = [
                                                V
                                              ] : s.push(
                                                V
                                              ), r++;
                                            }
                                            var q = H === r;
                                          } else
                                            var q = !0;
                                          if (q) {
                                            if (w.byteOffset !== void 0) {
                                              let L = w.byteOffset;
                                              const H = r;
                                              if (!(typeof L == "number" && isFinite(
                                                L
                                              ))) {
                                                const V = {
                                                  instancePath: t + "/body/" + g.replace(
                                                    /~/g,
                                                    "~0"
                                                  ).replace(
                                                    /\//g,
                                                    "~1"
                                                  ) + "/byteOffset",
                                                  schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/properties/byteOffset/type",
                                                  keyword: "type",
                                                  params: {
                                                    type: "number"
                                                  },
                                                  message: "must be number"
                                                };
                                                s === null ? s = [
                                                  V
                                                ] : s.push(
                                                  V
                                                ), r++;
                                              }
                                              var q = H === r;
                                            } else
                                              var q = !0;
                                            if (q)
                                              if (w.length !== void 0) {
                                                let L = w.length;
                                                const H = r;
                                                if (!(typeof L == "number" && isFinite(
                                                  L
                                                ))) {
                                                  const V = {
                                                    instancePath: t + "/body/" + g.replace(
                                                      /~/g,
                                                      "~0"
                                                    ).replace(
                                                      /\//g,
                                                      "~1"
                                                    ) + "/length",
                                                    schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/properties/length/type",
                                                    keyword: "type",
                                                    params: {
                                                      type: "number"
                                                    },
                                                    message: "must be number"
                                                  };
                                                  s === null ? s = [
                                                    V
                                                  ] : s.push(
                                                    V
                                                  ), r++;
                                                }
                                                var q = H === r;
                                              } else
                                                var q = !0;
                                          }
                                        }
                                      }
                                    }
                                  }
                                } else {
                                  const I = {
                                    instancePath: t + "/body/" + g.replace(
                                      /~/g,
                                      "~0"
                                    ).replace(
                                      /\//g,
                                      "~1"
                                    ),
                                    schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/1/type",
                                    keyword: "type",
                                    params: {
                                      type: "object"
                                    },
                                    message: "must be object"
                                  };
                                  s === null ? s = [
                                    I
                                  ] : s.push(
                                    I
                                  ), r++;
                                }
                              var P = x === r;
                              if (B = B || P, !B) {
                                const I = r;
                                if (r === I)
                                  if (w && typeof w == "object" && !Array.isArray(
                                    w
                                  )) {
                                    let L;
                                    if (w.lastModified === void 0 && (L = "lastModified") || w.name === void 0 && (L = "name") || w.size === void 0 && (L = "size") || w.type === void 0 && (L = "type") || w.webkitRelativePath === void 0 && (L = "webkitRelativePath")) {
                                      const H = {
                                        instancePath: t + "/body/" + g.replace(
                                          /~/g,
                                          "~0"
                                        ).replace(
                                          /\//g,
                                          "~1"
                                        ),
                                        schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/2/required",
                                        keyword: "required",
                                        params: {
                                          missingProperty: L
                                        },
                                        message: "must have required property '" + L + "'"
                                      };
                                      s === null ? s = [
                                        H
                                      ] : s.push(
                                        H
                                      ), r++;
                                    } else {
                                      const H = r;
                                      for (const ee in w)
                                        if (!(ee === "size" || ee === "type" || ee === "lastModified" || ee === "name" || ee === "webkitRelativePath")) {
                                          const V = {
                                            instancePath: t + "/body/" + g.replace(
                                              /~/g,
                                              "~0"
                                            ).replace(
                                              /\//g,
                                              "~1"
                                            ),
                                            schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/2/additionalProperties",
                                            keyword: "additionalProperties",
                                            params: {
                                              additionalProperty: ee
                                            },
                                            message: "must NOT have additional properties"
                                          };
                                          s === null ? s = [
                                            V
                                          ] : s.push(
                                            V
                                          ), r++;
                                          break;
                                        }
                                      if (H === r) {
                                        if (w.size !== void 0) {
                                          let ee = w.size;
                                          const V = r;
                                          if (!(typeof ee == "number" && isFinite(
                                            ee
                                          ))) {
                                            const le = {
                                              instancePath: t + "/body/" + g.replace(
                                                /~/g,
                                                "~0"
                                              ).replace(
                                                /\//g,
                                                "~1"
                                              ) + "/size",
                                              schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/2/properties/size/type",
                                              keyword: "type",
                                              params: {
                                                type: "number"
                                              },
                                              message: "must be number"
                                            };
                                            s === null ? s = [
                                              le
                                            ] : s.push(
                                              le
                                            ), r++;
                                          }
                                          var m = V === r;
                                        } else
                                          var m = !0;
                                        if (m) {
                                          if (w.type !== void 0) {
                                            const ee = r;
                                            if (typeof w.type != "string") {
                                              const le = {
                                                instancePath: t + "/body/" + g.replace(
                                                  /~/g,
                                                  "~0"
                                                ).replace(
                                                  /\//g,
                                                  "~1"
                                                ) + "/type",
                                                schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/2/properties/type/type",
                                                keyword: "type",
                                                params: {
                                                  type: "string"
                                                },
                                                message: "must be string"
                                              };
                                              s === null ? s = [
                                                le
                                              ] : s.push(
                                                le
                                              ), r++;
                                            }
                                            var m = ee === r;
                                          } else
                                            var m = !0;
                                          if (m) {
                                            if (w.lastModified !== void 0) {
                                              let ee = w.lastModified;
                                              const V = r;
                                              if (!(typeof ee == "number" && isFinite(
                                                ee
                                              ))) {
                                                const fe = {
                                                  instancePath: t + "/body/" + g.replace(
                                                    /~/g,
                                                    "~0"
                                                  ).replace(
                                                    /\//g,
                                                    "~1"
                                                  ) + "/lastModified",
                                                  schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/2/properties/lastModified/type",
                                                  keyword: "type",
                                                  params: {
                                                    type: "number"
                                                  },
                                                  message: "must be number"
                                                };
                                                s === null ? s = [
                                                  fe
                                                ] : s.push(
                                                  fe
                                                ), r++;
                                              }
                                              var m = V === r;
                                            } else
                                              var m = !0;
                                            if (m) {
                                              if (w.name !== void 0) {
                                                const ee = r;
                                                if (typeof w.name != "string") {
                                                  const le = {
                                                    instancePath: t + "/body/" + g.replace(
                                                      /~/g,
                                                      "~0"
                                                    ).replace(
                                                      /\//g,
                                                      "~1"
                                                    ) + "/name",
                                                    schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/2/properties/name/type",
                                                    keyword: "type",
                                                    params: {
                                                      type: "string"
                                                    },
                                                    message: "must be string"
                                                  };
                                                  s === null ? s = [
                                                    le
                                                  ] : s.push(
                                                    le
                                                  ), r++;
                                                }
                                                var m = ee === r;
                                              } else
                                                var m = !0;
                                              if (m)
                                                if (w.webkitRelativePath !== void 0) {
                                                  const ee = r;
                                                  if (typeof w.webkitRelativePath != "string") {
                                                    const le = {
                                                      instancePath: t + "/body/" + g.replace(
                                                        /~/g,
                                                        "~0"
                                                      ).replace(
                                                        /\//g,
                                                        "~1"
                                                      ) + "/webkitRelativePath",
                                                      schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/2/properties/webkitRelativePath/type",
                                                      keyword: "type",
                                                      params: {
                                                        type: "string"
                                                      },
                                                      message: "must be string"
                                                    };
                                                    s === null ? s = [
                                                      le
                                                    ] : s.push(
                                                      le
                                                    ), r++;
                                                  }
                                                  var m = ee === r;
                                                } else
                                                  var m = !0;
                                            }
                                          }
                                        }
                                      }
                                    }
                                  } else {
                                    const L = {
                                      instancePath: t + "/body/" + g.replace(
                                        /~/g,
                                        "~0"
                                      ).replace(
                                        /\//g,
                                        "~1"
                                      ),
                                      schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf/2/type",
                                      keyword: "type",
                                      params: {
                                        type: "object"
                                      },
                                      message: "must be object"
                                    };
                                    s === null ? s = [
                                      L
                                    ] : s.push(
                                      L
                                    ), r++;
                                  }
                                var P = I === r;
                                B = B || P;
                              }
                            }
                            if (B)
                              r = O, s !== null && (O ? s.length = O : s = null);
                            else {
                              const x = {
                                instancePath: t + "/body/" + g.replace(
                                  /~/g,
                                  "~0"
                                ).replace(
                                  /\//g,
                                  "~1"
                                ),
                                schemaPath: "#/properties/body/anyOf/2/additionalProperties/anyOf",
                                keyword: "anyOf",
                                params: {},
                                message: "must match a schema in anyOf"
                              };
                              s === null ? s = [
                                x
                              ] : s.push(
                                x
                              ), r++;
                            }
                            var j = M === r;
                            if (!j)
                              break;
                          }
                        else {
                          const g = {
                            instancePath: t + "/body",
                            schemaPath: "#/properties/body/anyOf/2/type",
                            keyword: "type",
                            params: {
                              type: "object"
                            },
                            message: "must be object"
                          };
                          s === null ? s = [g] : s.push(g), r++;
                        }
                      var h = T === r;
                      K = K || h;
                    }
                  }
                  if (K)
                    r = J, s !== null && (J ? s.length = J : s = null);
                  else {
                    const S = {
                      instancePath: t + "/body",
                      schemaPath: "#/properties/body/anyOf",
                      keyword: "anyOf",
                      params: {},
                      message: "must match a schema in anyOf"
                    };
                    return s === null ? s = [S] : s.push(S), r++, Pe.errors = s, !1;
                  }
                  var u = N === r;
                } else
                  var u = !0;
            }
          }
        }
      }
    } else
      return Pe.errors = [
        {
          instancePath: t,
          schemaPath: "#/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object"
        }
      ], !1;
  return Pe.errors = s, r === 0;
}
const zi = {
  properties: {
    relativeUri: {
      type: "string",
      description: "Request path following the domain:port part – after any URL rewriting rules (e.g. apache .htaccess) have been applied."
    },
    scriptPath: {
      type: "string",
      description: "Path of the .php file to execute."
    },
    protocol: { type: "string", description: "Request protocol." },
    method: {
      $ref: "#/definitions/HTTPMethod",
      description: "Request method. Default: `GET`."
    },
    headers: {
      $ref: "#/definitions/PHPRequestHeaders",
      description: "Request headers."
    },
    body: {
      anyOf: [
        { type: "string" },
        {
          type: "object",
          properties: {
            BYTES_PER_ELEMENT: { type: "number" },
            buffer: {
              type: "object",
              properties: { byteLength: { type: "number" } },
              required: ["byteLength"],
              additionalProperties: !1
            },
            byteLength: { type: "number" },
            byteOffset: { type: "number" },
            length: { type: "number" }
          },
          required: [
            "BYTES_PER_ELEMENT",
            "buffer",
            "byteLength",
            "byteOffset",
            "length"
          ],
          additionalProperties: { type: "number" }
        }
      ],
      description: "Request body."
    },
    env: {
      type: "object",
      additionalProperties: { type: "string" },
      description: "Environment variables to set for this run."
    },
    $_SERVER: {
      type: "object",
      additionalProperties: { type: "string" },
      description: "$_SERVER entries to set for this run."
    },
    code: {
      type: "string",
      description: "The code snippet to eval instead of a php file."
    },
    usePrimaryPhp: {
      type: "boolean",
      description: `Run on the primary PHP instance instead of any pooled instance.

Pooled instances see shared paths through a proxy filesystem whose node cache is not invalidated when the primary deletes a file. A job that spans several runs and rewrites its own state files must stay on the primary so every run sees the same filesystem. The run waits for the primary to become free.`
    }
  }
};
function pe(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  if (r === 0)
    if (e && typeof e == "object" && !Array.isArray(e)) {
      const q = r;
      for (const m in e)
        if (!tt.call(zi.properties, m))
          return pe.errors = [
            {
              instancePath: t,
              schemaPath: "#/additionalProperties",
              keyword: "additionalProperties",
              params: { additionalProperty: m },
              message: "must NOT have additional properties"
            }
          ], !1;
      if (q === r) {
        if (e.relativeUri !== void 0) {
          const m = r;
          if (typeof e.relativeUri != "string")
            return pe.errors = [
              {
                instancePath: t + "/relativeUri",
                schemaPath: "#/properties/relativeUri/type",
                keyword: "type",
                params: { type: "string" },
                message: "must be string"
              }
            ], !1;
          var u = m === r;
        } else
          var u = !0;
        if (u) {
          if (e.scriptPath !== void 0) {
            const m = r;
            if (typeof e.scriptPath != "string")
              return pe.errors = [
                {
                  instancePath: t + "/scriptPath",
                  schemaPath: "#/properties/scriptPath/type",
                  keyword: "type",
                  params: { type: "string" },
                  message: "must be string"
                }
              ], !1;
            var u = m === r;
          } else
            var u = !0;
          if (u) {
            if (e.protocol !== void 0) {
              const m = r;
              if (typeof e.protocol != "string")
                return pe.errors = [
                  {
                    instancePath: t + "/protocol",
                    schemaPath: "#/properties/protocol/type",
                    keyword: "type",
                    params: { type: "string" },
                    message: "must be string"
                  }
                ], !1;
              var u = m === r;
            } else
              var u = !0;
            if (u) {
              if (e.method !== void 0) {
                let m = e.method;
                const j = r;
                if (typeof m != "string")
                  return pe.errors = [
                    {
                      instancePath: t + "/method",
                      schemaPath: "#/definitions/HTTPMethod/type",
                      keyword: "type",
                      params: { type: "string" },
                      message: "must be string"
                    }
                  ], !1;
                if (!(m === "GET" || m === "POST" || m === "HEAD" || m === "OPTIONS" || m === "PATCH" || m === "PUT" || m === "DELETE"))
                  return pe.errors = [
                    {
                      instancePath: t + "/method",
                      schemaPath: "#/definitions/HTTPMethod/enum",
                      keyword: "enum",
                      params: {
                        allowedValues: Ut.enum
                      },
                      message: "must be equal to one of the allowed values"
                    }
                  ], !1;
                var u = j === r;
              } else
                var u = !0;
              if (u) {
                if (e.headers !== void 0) {
                  let m = e.headers;
                  const j = r;
                  if (r === r)
                    if (m && typeof m == "object" && !Array.isArray(m))
                      for (const E in m) {
                        const N = r;
                        if (typeof m[E] != "string")
                          return pe.errors = [
                            {
                              instancePath: t + "/headers/" + E.replace(
                                /~/g,
                                "~0"
                              ).replace(
                                /\//g,
                                "~1"
                              ),
                              schemaPath: "#/definitions/PHPRequestHeaders/additionalProperties/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        var f = N === r;
                        if (!f)
                          break;
                      }
                    else
                      return pe.errors = [
                        {
                          instancePath: t + "/headers",
                          schemaPath: "#/definitions/PHPRequestHeaders/type",
                          keyword: "type",
                          params: { type: "object" },
                          message: "must be object"
                        }
                      ], !1;
                  var u = j === r;
                } else
                  var u = !0;
                if (u) {
                  if (e.body !== void 0) {
                    let m = e.body;
                    const j = r, W = r;
                    let X = !1;
                    const E = r;
                    if (typeof m != "string") {
                      const J = {
                        instancePath: t + "/body",
                        schemaPath: "#/properties/body/anyOf/0/type",
                        keyword: "type",
                        params: { type: "string" },
                        message: "must be string"
                      };
                      s === null ? s = [J] : s.push(J), r++;
                    }
                    var h = E === r;
                    if (X = X || h, !X) {
                      const J = r;
                      if (r === J)
                        if (m && typeof m == "object" && !Array.isArray(m)) {
                          let Q;
                          if (m.BYTES_PER_ELEMENT === void 0 && (Q = "BYTES_PER_ELEMENT") || m.buffer === void 0 && (Q = "buffer") || m.byteLength === void 0 && (Q = "byteLength") || m.byteOffset === void 0 && (Q = "byteOffset") || m.length === void 0 && (Q = "length")) {
                            const b = {
                              instancePath: t + "/body",
                              schemaPath: "#/properties/body/anyOf/1/required",
                              keyword: "required",
                              params: {
                                missingProperty: Q
                              },
                              message: "must have required property '" + Q + "'"
                            };
                            s === null ? s = [b] : s.push(b), r++;
                          } else {
                            const b = r;
                            for (const S in m)
                              if (!(S === "BYTES_PER_ELEMENT" || S === "buffer" || S === "byteLength" || S === "byteOffset" || S === "length")) {
                                let $ = m[S];
                                const T = r;
                                if (!(typeof $ == "number" && isFinite(
                                  $
                                ))) {
                                  const v = {
                                    instancePath: t + "/body/" + S.replace(
                                      /~/g,
                                      "~0"
                                    ).replace(
                                      /\//g,
                                      "~1"
                                    ),
                                    schemaPath: "#/properties/body/anyOf/1/additionalProperties/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  };
                                  s === null ? s = [
                                    v
                                  ] : s.push(
                                    v
                                  ), r++;
                                }
                                var _ = T === r;
                                if (!_)
                                  break;
                              }
                            if (b === r) {
                              if (m.BYTES_PER_ELEMENT !== void 0) {
                                let S = m.BYTES_PER_ELEMENT;
                                const $ = r;
                                if (!(typeof S == "number" && isFinite(
                                  S
                                ))) {
                                  const T = {
                                    instancePath: t + "/body/BYTES_PER_ELEMENT",
                                    schemaPath: "#/properties/body/anyOf/1/properties/BYTES_PER_ELEMENT/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  };
                                  s === null ? s = [
                                    T
                                  ] : s.push(
                                    T
                                  ), r++;
                                }
                                var y = $ === r;
                              } else
                                var y = !0;
                              if (y) {
                                if (m.buffer !== void 0) {
                                  let S = m.buffer;
                                  const $ = r;
                                  if (r === $)
                                    if (S && typeof S == "object" && !Array.isArray(
                                      S
                                    )) {
                                      let v;
                                      if (S.byteLength === void 0 && (v = "byteLength")) {
                                        const g = {
                                          instancePath: t + "/body/buffer",
                                          schemaPath: "#/properties/body/anyOf/1/properties/buffer/required",
                                          keyword: "required",
                                          params: {
                                            missingProperty: v
                                          },
                                          message: "must have required property '" + v + "'"
                                        };
                                        s === null ? s = [
                                          g
                                        ] : s.push(
                                          g
                                        ), r++;
                                      } else {
                                        const g = r;
                                        for (const w in S)
                                          if (w !== "byteLength") {
                                            const M = {
                                              instancePath: t + "/body/buffer",
                                              schemaPath: "#/properties/body/anyOf/1/properties/buffer/additionalProperties",
                                              keyword: "additionalProperties",
                                              params: {
                                                additionalProperty: w
                                              },
                                              message: "must NOT have additional properties"
                                            };
                                            s === null ? s = [
                                              M
                                            ] : s.push(
                                              M
                                            ), r++;
                                            break;
                                          }
                                        if (g === r && S.byteLength !== void 0) {
                                          let w = S.byteLength;
                                          if (!(typeof w == "number" && isFinite(
                                            w
                                          ))) {
                                            const M = {
                                              instancePath: t + "/body/buffer/byteLength",
                                              schemaPath: "#/properties/body/anyOf/1/properties/buffer/properties/byteLength/type",
                                              keyword: "type",
                                              params: {
                                                type: "number"
                                              },
                                              message: "must be number"
                                            };
                                            s === null ? s = [
                                              M
                                            ] : s.push(
                                              M
                                            ), r++;
                                          }
                                        }
                                      }
                                    } else {
                                      const v = {
                                        instancePath: t + "/body/buffer",
                                        schemaPath: "#/properties/body/anyOf/1/properties/buffer/type",
                                        keyword: "type",
                                        params: {
                                          type: "object"
                                        },
                                        message: "must be object"
                                      };
                                      s === null ? s = [
                                        v
                                      ] : s.push(
                                        v
                                      ), r++;
                                    }
                                  var y = $ === r;
                                } else
                                  var y = !0;
                                if (y) {
                                  if (m.byteLength !== void 0) {
                                    let S = m.byteLength;
                                    const $ = r;
                                    if (!(typeof S == "number" && isFinite(
                                      S
                                    ))) {
                                      const v = {
                                        instancePath: t + "/body/byteLength",
                                        schemaPath: "#/properties/body/anyOf/1/properties/byteLength/type",
                                        keyword: "type",
                                        params: {
                                          type: "number"
                                        },
                                        message: "must be number"
                                      };
                                      s === null ? s = [
                                        v
                                      ] : s.push(
                                        v
                                      ), r++;
                                    }
                                    var y = $ === r;
                                  } else
                                    var y = !0;
                                  if (y) {
                                    if (m.byteOffset !== void 0) {
                                      let S = m.byteOffset;
                                      const $ = r;
                                      if (!(typeof S == "number" && isFinite(
                                        S
                                      ))) {
                                        const v = {
                                          instancePath: t + "/body/byteOffset",
                                          schemaPath: "#/properties/body/anyOf/1/properties/byteOffset/type",
                                          keyword: "type",
                                          params: {
                                            type: "number"
                                          },
                                          message: "must be number"
                                        };
                                        s === null ? s = [
                                          v
                                        ] : s.push(
                                          v
                                        ), r++;
                                      }
                                      var y = $ === r;
                                    } else
                                      var y = !0;
                                    if (y)
                                      if (m.length !== void 0) {
                                        let S = m.length;
                                        const $ = r;
                                        if (!(typeof S == "number" && isFinite(
                                          S
                                        ))) {
                                          const v = {
                                            instancePath: t + "/body/length",
                                            schemaPath: "#/properties/body/anyOf/1/properties/length/type",
                                            keyword: "type",
                                            params: {
                                              type: "number"
                                            },
                                            message: "must be number"
                                          };
                                          s === null ? s = [
                                            v
                                          ] : s.push(
                                            v
                                          ), r++;
                                        }
                                        var y = $ === r;
                                      } else
                                        var y = !0;
                                  }
                                }
                              }
                            }
                          }
                        } else {
                          const Q = {
                            instancePath: t + "/body",
                            schemaPath: "#/properties/body/anyOf/1/type",
                            keyword: "type",
                            params: {
                              type: "object"
                            },
                            message: "must be object"
                          };
                          s === null ? s = [Q] : s.push(Q), r++;
                        }
                      var h = J === r;
                      X = X || h;
                    }
                    if (X)
                      r = W, s !== null && (W ? s.length = W : s = null);
                    else {
                      const J = {
                        instancePath: t + "/body",
                        schemaPath: "#/properties/body/anyOf",
                        keyword: "anyOf",
                        params: {},
                        message: "must match a schema in anyOf"
                      };
                      return s === null ? s = [J] : s.push(J), r++, pe.errors = s, !1;
                    }
                    var u = j === r;
                  } else
                    var u = !0;
                  if (u) {
                    if (e.env !== void 0) {
                      let m = e.env;
                      const j = r;
                      if (r === j)
                        if (m && typeof m == "object" && !Array.isArray(m))
                          for (const X in m) {
                            const E = r;
                            if (typeof m[X] != "string")
                              return pe.errors = [
                                {
                                  instancePath: t + "/env/" + X.replace(
                                    /~/g,
                                    "~0"
                                  ).replace(
                                    /\//g,
                                    "~1"
                                  ),
                                  schemaPath: "#/properties/env/additionalProperties/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                }
                              ], !1;
                            var P = E === r;
                            if (!P)
                              break;
                          }
                        else
                          return pe.errors = [
                            {
                              instancePath: t + "/env",
                              schemaPath: "#/properties/env/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var u = j === r;
                    } else
                      var u = !0;
                    if (u) {
                      if (e.$_SERVER !== void 0) {
                        let m = e.$_SERVER;
                        const j = r;
                        if (r === j)
                          if (m && typeof m == "object" && !Array.isArray(m))
                            for (const X in m) {
                              const E = r;
                              if (typeof m[X] != "string")
                                return pe.errors = [
                                  {
                                    instancePath: t + "/$_SERVER/" + X.replace(
                                      /~/g,
                                      "~0"
                                    ).replace(
                                      /\//g,
                                      "~1"
                                    ),
                                    schemaPath: "#/properties/%24_SERVER/additionalProperties/type",
                                    keyword: "type",
                                    params: {
                                      type: "string"
                                    },
                                    message: "must be string"
                                  }
                                ], !1;
                              var k = E === r;
                              if (!k)
                                break;
                            }
                          else
                            return pe.errors = [
                              {
                                instancePath: t + "/$_SERVER",
                                schemaPath: "#/properties/%24_SERVER/type",
                                keyword: "type",
                                params: {
                                  type: "object"
                                },
                                message: "must be object"
                              }
                            ], !1;
                        var u = j === r;
                      } else
                        var u = !0;
                      if (u) {
                        if (e.code !== void 0) {
                          const m = r;
                          if (typeof e.code != "string")
                            return pe.errors = [
                              {
                                instancePath: t + "/code",
                                schemaPath: "#/properties/code/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var u = m === r;
                        } else
                          var u = !0;
                        if (u)
                          if (e.usePrimaryPhp !== void 0) {
                            const m = r;
                            if (typeof e.usePrimaryPhp != "boolean")
                              return pe.errors = [
                                {
                                  instancePath: t + "/usePrimaryPhp",
                                  schemaPath: "#/properties/usePrimaryPhp/type",
                                  keyword: "type",
                                  params: {
                                    type: "boolean"
                                  },
                                  message: "must be boolean"
                                }
                              ], !1;
                            var u = m === r;
                          } else
                            var u = !0;
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    } else
      return pe.errors = [
        {
          instancePath: t,
          schemaPath: "#/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object"
        }
      ], !1;
  return pe.errors = s, r === 0;
}
function a(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  if (r === 0)
    if (e && typeof e == "object" && !Array.isArray(e)) {
      let Nr;
      if (e.step === void 0 && (Nr = "step"))
        return a.errors = [
          {
            instancePath: t,
            schemaPath: "#/required",
            keyword: "required",
            params: { missingProperty: Nr },
            message: "must have required property '" + Nr + "'"
          }
        ], !1;
      {
        const te = e.step;
        if (typeof te == "string")
          if (te === "activatePlugin") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.pluginPath === void 0 && (d = "pluginPath") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/0/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "pluginPath" || i === "pluginName"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/0/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/0/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/0/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var u = R === r;
                            } else
                              var u = !0;
                            if (u)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/0/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var u = p === r;
                              } else
                                var u = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/0/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var f = c === r;
                    } else
                      var f = !0;
                    if (f) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/0/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "activatePlugin")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/0/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "activatePlugin"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var f = c === r;
                      } else
                        var f = !0;
                      if (f) {
                        if (e.pluginPath !== void 0) {
                          const i = r;
                          if (typeof e.pluginPath != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/pluginPath",
                                schemaPath: "#/oneOf/0/properties/pluginPath/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var f = i === r;
                        } else
                          var f = !0;
                        if (f)
                          if (e.pluginName !== void 0) {
                            const i = r;
                            if (typeof e.pluginName != "string")
                              return a.errors = [
                                {
                                  instancePath: t + "/pluginName",
                                  schemaPath: "#/oneOf/0/properties/pluginName/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                }
                              ], !1;
                            var f = i === r;
                          } else
                            var f = !0;
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/0/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "activateTheme") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.step === void 0 && (d = "step") || e.themeFolderName === void 0 && (d = "themeFolderName"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/1/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "themeFolderName"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/1/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/1/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/1/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var h = R === r;
                            } else
                              var h = !0;
                            if (h)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/1/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var h = p === r;
                              } else
                                var h = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/1/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var _ = c === r;
                    } else
                      var _ = !0;
                    if (_) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/1/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "activateTheme")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/1/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "activateTheme"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var _ = c === r;
                      } else
                        var _ = !0;
                      if (_)
                        if (e.themeFolderName !== void 0) {
                          const i = r;
                          if (typeof e.themeFolderName != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/themeFolderName",
                                schemaPath: "#/oneOf/1/properties/themeFolderName/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var _ = i === r;
                        } else
                          var _ = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/1/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "cp") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.fromPath === void 0 && (d = "fromPath") || e.step === void 0 && (d = "step") || e.toPath === void 0 && (d = "toPath"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/2/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "fromPath" || i === "toPath"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/2/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/2/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/2/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var y = R === r;
                            } else
                              var y = !0;
                            if (y)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/2/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var y = p === r;
                              } else
                                var y = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/2/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var P = c === r;
                    } else
                      var P = !0;
                    if (P) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/2/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "cp")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/2/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "cp"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var P = c === r;
                      } else
                        var P = !0;
                      if (P) {
                        if (e.fromPath !== void 0) {
                          const i = r;
                          if (typeof e.fromPath != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/fromPath",
                                schemaPath: "#/oneOf/2/properties/fromPath/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var P = i === r;
                        } else
                          var P = !0;
                        if (P)
                          if (e.toPath !== void 0) {
                            const i = r;
                            if (typeof e.toPath != "string")
                              return a.errors = [
                                {
                                  instancePath: t + "/toPath",
                                  schemaPath: "#/oneOf/2/properties/toPath/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                }
                              ], !1;
                            var P = i === r;
                          } else
                            var P = !0;
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/2/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "defineWpConfigConsts") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.consts === void 0 && (d = "consts") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/3/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "consts" || i === "method" || i === "virtualize"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/3/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/3/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/3/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var k = R === r;
                            } else
                              var k = !0;
                            if (k)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/3/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var k = p === r;
                              } else
                                var k = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/3/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var q = c === r;
                    } else
                      var q = !0;
                    if (q) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/3/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "defineWpConfigConsts")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/3/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "defineWpConfigConsts"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var q = c === r;
                      } else
                        var q = !0;
                      if (q) {
                        if (e.consts !== void 0) {
                          let i = e.consts;
                          const c = r;
                          if (r === c && !(i && typeof i == "object" && !Array.isArray(
                            i
                          )))
                            return a.errors = [
                              {
                                instancePath: t + "/consts",
                                schemaPath: "#/oneOf/3/properties/consts/type",
                                keyword: "type",
                                params: {
                                  type: "object"
                                },
                                message: "must be object"
                              }
                            ], !1;
                          var q = c === r;
                        } else
                          var q = !0;
                        if (q) {
                          if (e.method !== void 0) {
                            let i = e.method;
                            const c = r;
                            if (typeof i != "string")
                              return a.errors = [
                                {
                                  instancePath: t + "/method",
                                  schemaPath: "#/oneOf/3/properties/method/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                }
                              ], !1;
                            if (!(i === "rewrite-wp-config" || i === "define-before-run"))
                              return a.errors = [
                                {
                                  instancePath: t + "/method",
                                  schemaPath: "#/oneOf/3/properties/method/enum",
                                  keyword: "enum",
                                  params: {
                                    allowedValues: ze.oneOf[3].properties.method.enum
                                  },
                                  message: "must be equal to one of the allowed values"
                                }
                              ], !1;
                            var q = c === r;
                          } else
                            var q = !0;
                          if (q)
                            if (e.virtualize !== void 0) {
                              const i = r;
                              if (typeof e.virtualize != "boolean")
                                return a.errors = [
                                  {
                                    instancePath: t + "/virtualize",
                                    schemaPath: "#/oneOf/3/properties/virtualize/type",
                                    keyword: "type",
                                    params: {
                                      type: "boolean"
                                    },
                                    message: "must be boolean"
                                  }
                                ], !1;
                              var q = i === r;
                            } else
                              var q = !0;
                        }
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/3/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "defineSiteUrl") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.siteUrl === void 0 && (d = "siteUrl") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/4/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "siteUrl"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/4/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/4/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/4/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var m = R === r;
                            } else
                              var m = !0;
                            if (m)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/4/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var m = p === r;
                              } else
                                var m = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/4/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var j = c === r;
                    } else
                      var j = !0;
                    if (j) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/4/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "defineSiteUrl")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/4/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "defineSiteUrl"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var j = c === r;
                      } else
                        var j = !0;
                      if (j)
                        if (e.siteUrl !== void 0) {
                          const i = r;
                          if (typeof e.siteUrl != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/siteUrl",
                                schemaPath: "#/oneOf/4/properties/siteUrl/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var j = i === r;
                        } else
                          var j = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/4/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "enableMultisite") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/5/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "wpCliPath"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/5/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/5/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/5/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var W = R === r;
                            } else
                              var W = !0;
                            if (W)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/5/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var W = p === r;
                              } else
                                var W = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/5/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var X = c === r;
                    } else
                      var X = !0;
                    if (X) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/5/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "enableMultisite")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/5/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "enableMultisite"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var X = c === r;
                      } else
                        var X = !0;
                      if (X)
                        if (e.wpCliPath !== void 0) {
                          const i = r;
                          if (typeof e.wpCliPath != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/wpCliPath",
                                schemaPath: "#/oneOf/5/properties/wpCliPath/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var X = i === r;
                        } else
                          var X = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/5/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "importWxr") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.file === void 0 && (d = "file") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/6/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!tt.call(
                      ze.oneOf[6].properties,
                      i
                    ))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/6/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/6/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/6/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var E = R === r;
                            } else
                              var E = !0;
                            if (E)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/6/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var E = p === r;
                              } else
                                var E = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/6/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var N = c === r;
                    } else
                      var N = !0;
                    if (N) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/6/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "importWxr")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/6/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "importWxr"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var N = c === r;
                      } else
                        var N = !0;
                      if (N) {
                        if (e.file !== void 0) {
                          const i = r;
                          re(e.file, {
                            instancePath: t + "/file",
                            parentData: e,
                            parentDataProperty: "file",
                            rootData: l
                          }) || (s = s === null ? re.errors : s.concat(
                            re.errors
                          ), r = s.length);
                          var N = i === r;
                        } else
                          var N = !0;
                        if (N) {
                          if (e.fetchAttachments !== void 0) {
                            const i = r;
                            if (typeof e.fetchAttachments != "boolean")
                              return a.errors = [
                                {
                                  instancePath: t + "/fetchAttachments",
                                  schemaPath: "#/oneOf/6/properties/fetchAttachments/type",
                                  keyword: "type",
                                  params: {
                                    type: "boolean"
                                  },
                                  message: "must be boolean"
                                }
                              ], !1;
                            var N = i === r;
                          } else
                            var N = !0;
                          if (N) {
                            if (e.rewriteUrls !== void 0) {
                              const i = r;
                              if (typeof e.rewriteUrls != "boolean")
                                return a.errors = [
                                  {
                                    instancePath: t + "/rewriteUrls",
                                    schemaPath: "#/oneOf/6/properties/rewriteUrls/type",
                                    keyword: "type",
                                    params: {
                                      type: "boolean"
                                    },
                                    message: "must be boolean"
                                  }
                                ], !1;
                              var N = i === r;
                            } else
                              var N = !0;
                            if (N) {
                              if (e.urlMapping !== void 0) {
                                let i = e.urlMapping;
                                const c = r;
                                if (r === c)
                                  if (i && typeof i == "object" && !Array.isArray(
                                    i
                                  ))
                                    for (const p in i) {
                                      const R = r;
                                      if (typeof i[p] != "string")
                                        return a.errors = [
                                          {
                                            instancePath: t + "/urlMapping/" + p.replace(
                                              /~/g,
                                              "~0"
                                            ).replace(
                                              /\//g,
                                              "~1"
                                            ),
                                            schemaPath: "#/oneOf/6/properties/urlMapping/additionalProperties/type",
                                            keyword: "type",
                                            params: {
                                              type: "string"
                                            },
                                            message: "must be string"
                                          }
                                        ], !1;
                                      var J = R === r;
                                      if (!J)
                                        break;
                                    }
                                  else
                                    return a.errors = [
                                      {
                                        instancePath: t + "/urlMapping",
                                        schemaPath: "#/oneOf/6/properties/urlMapping/type",
                                        keyword: "type",
                                        params: {
                                          type: "object"
                                        },
                                        message: "must be object"
                                      }
                                    ], !1;
                                var N = c === r;
                              } else
                                var N = !0;
                              if (N) {
                                if (e.importComments !== void 0) {
                                  const i = r;
                                  if (typeof e.importComments != "boolean")
                                    return a.errors = [
                                      {
                                        instancePath: t + "/importComments",
                                        schemaPath: "#/oneOf/6/properties/importComments/type",
                                        keyword: "type",
                                        params: {
                                          type: "boolean"
                                        },
                                        message: "must be boolean"
                                      }
                                    ], !1;
                                  var N = i === r;
                                } else
                                  var N = !0;
                                if (N) {
                                  if (e.defaultAuthorUsername !== void 0) {
                                    const i = r;
                                    if (typeof e.defaultAuthorUsername != "string")
                                      return a.errors = [
                                        {
                                          instancePath: t + "/defaultAuthorUsername",
                                          schemaPath: "#/oneOf/6/properties/defaultAuthorUsername/type",
                                          keyword: "type",
                                          params: {
                                            type: "string"
                                          },
                                          message: "must be string"
                                        }
                                      ], !1;
                                    var N = i === r;
                                  } else
                                    var N = !0;
                                  if (N) {
                                    if (e.authorsMode !== void 0) {
                                      let i = e.authorsMode;
                                      const c = r;
                                      if (typeof i != "string")
                                        return a.errors = [
                                          {
                                            instancePath: t + "/authorsMode",
                                            schemaPath: "#/oneOf/6/properties/authorsMode/type",
                                            keyword: "type",
                                            params: {
                                              type: "string"
                                            },
                                            message: "must be string"
                                          }
                                        ], !1;
                                      if (!(i === "create" || i === "default-author" || i === "map"))
                                        return a.errors = [
                                          {
                                            instancePath: t + "/authorsMode",
                                            schemaPath: "#/oneOf/6/properties/authorsMode/enum",
                                            keyword: "enum",
                                            params: {
                                              allowedValues: ze.oneOf[6].properties.authorsMode.enum
                                            },
                                            message: "must be equal to one of the allowed values"
                                          }
                                        ], !1;
                                      var N = c === r;
                                    } else
                                      var N = !0;
                                    if (N) {
                                      if (e.authorsMap !== void 0) {
                                        let i = e.authorsMap;
                                        const c = r;
                                        if (r === c)
                                          if (i && typeof i == "object" && !Array.isArray(
                                            i
                                          ))
                                            for (const p in i) {
                                              const R = r;
                                              if (typeof i[p] != "string")
                                                return a.errors = [
                                                  {
                                                    instancePath: t + "/authorsMap/" + p.replace(
                                                      /~/g,
                                                      "~0"
                                                    ).replace(
                                                      /\//g,
                                                      "~1"
                                                    ),
                                                    schemaPath: "#/oneOf/6/properties/authorsMap/additionalProperties/type",
                                                    keyword: "type",
                                                    params: {
                                                      type: "string"
                                                    },
                                                    message: "must be string"
                                                  }
                                                ], !1;
                                              var K = R === r;
                                              if (!K)
                                                break;
                                            }
                                          else
                                            return a.errors = [
                                              {
                                                instancePath: t + "/authorsMap",
                                                schemaPath: "#/oneOf/6/properties/authorsMap/type",
                                                keyword: "type",
                                                params: {
                                                  type: "object"
                                                },
                                                message: "must be object"
                                              }
                                            ], !1;
                                        var N = c === r;
                                      } else
                                        var N = !0;
                                      if (N) {
                                        if (e.importUsers !== void 0) {
                                          const i = r;
                                          if (typeof e.importUsers != "boolean")
                                            return a.errors = [
                                              {
                                                instancePath: t + "/importUsers",
                                                schemaPath: "#/oneOf/6/properties/importUsers/type",
                                                keyword: "type",
                                                params: {
                                                  type: "boolean"
                                                },
                                                message: "must be boolean"
                                              }
                                            ], !1;
                                          var N = i === r;
                                        } else
                                          var N = !0;
                                        if (N)
                                          if (e.importer !== void 0) {
                                            let i = e.importer;
                                            const c = r;
                                            if (typeof i != "string")
                                              return a.errors = [
                                                {
                                                  instancePath: t + "/importer",
                                                  schemaPath: "#/oneOf/6/properties/importer/type",
                                                  keyword: "type",
                                                  params: {
                                                    type: "string"
                                                  },
                                                  message: "must be string"
                                                }
                                              ], !1;
                                            if (!(i === "data-liberation" || i === "default"))
                                              return a.errors = [
                                                {
                                                  instancePath: t + "/importer",
                                                  schemaPath: "#/oneOf/6/properties/importer/enum",
                                                  keyword: "enum",
                                                  params: {
                                                    allowedValues: ze.oneOf[6].properties.importer.enum
                                                  },
                                                  message: "must be equal to one of the allowed values"
                                                }
                                              ], !1;
                                            var N = c === r;
                                          } else
                                            var N = !0;
                                      }
                                    }
                                  }
                                }
                              }
                            }
                          }
                        }
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/6/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "importThemeStarterContent") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/7/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "themeSlug"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/7/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/7/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/7/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var Q = R === r;
                            } else
                              var Q = !0;
                            if (Q)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/7/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var Q = p === r;
                              } else
                                var Q = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/7/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var b = c === r;
                    } else
                      var b = !0;
                    if (b) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/7/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "importThemeStarterContent")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/7/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "importThemeStarterContent"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var b = c === r;
                      } else
                        var b = !0;
                      if (b)
                        if (e.themeSlug !== void 0) {
                          const i = r;
                          if (typeof e.themeSlug != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/themeSlug",
                                schemaPath: "#/oneOf/7/properties/themeSlug/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var b = i === r;
                        } else
                          var b = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/7/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "importWordPressFiles") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.step === void 0 && (d = "step") || e.wordPressFilesZip === void 0 && (d = "wordPressFilesZip"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/8/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "wordPressFilesZip" || i === "pathInZip"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/8/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/8/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/8/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var S = R === r;
                            } else
                              var S = !0;
                            if (S)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/8/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var S = p === r;
                              } else
                                var S = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/8/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var $ = c === r;
                    } else
                      var $ = !0;
                    if ($) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/8/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "importWordPressFiles")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/8/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "importWordPressFiles"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var $ = c === r;
                      } else
                        var $ = !0;
                      if ($) {
                        if (e.wordPressFilesZip !== void 0) {
                          const i = r;
                          re(
                            e.wordPressFilesZip,
                            {
                              instancePath: t + "/wordPressFilesZip",
                              parentData: e,
                              parentDataProperty: "wordPressFilesZip",
                              rootData: l
                            }
                          ) || (s = s === null ? re.errors : s.concat(
                            re.errors
                          ), r = s.length);
                          var $ = i === r;
                        } else
                          var $ = !0;
                        if ($)
                          if (e.pathInZip !== void 0) {
                            const i = r;
                            if (typeof e.pathInZip != "string")
                              return a.errors = [
                                {
                                  instancePath: t + "/pathInZip",
                                  schemaPath: "#/oneOf/8/properties/pathInZip/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                }
                              ], !1;
                            var $ = i === r;
                          } else
                            var $ = !0;
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/8/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "installPlugin") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.pluginData === void 0 && (d = "pluginData") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/9/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "ifAlreadyInstalled" || i === "step" || i === "pluginData" || i === "pluginZipFile" || i === "options"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/9/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/9/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/9/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var T = R === r;
                            } else
                              var T = !0;
                            if (T)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/9/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var T = p === r;
                              } else
                                var T = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/9/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var v = c === r;
                    } else
                      var v = !0;
                    if (v) {
                      if (e.ifAlreadyInstalled !== void 0) {
                        let i = e.ifAlreadyInstalled;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/ifAlreadyInstalled",
                              schemaPath: "#/oneOf/9/properties/ifAlreadyInstalled/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (!(i === "overwrite" || i === "skip" || i === "error"))
                          return a.errors = [
                            {
                              instancePath: t + "/ifAlreadyInstalled",
                              schemaPath: "#/oneOf/9/properties/ifAlreadyInstalled/enum",
                              keyword: "enum",
                              params: {
                                allowedValues: ze.oneOf[9].properties.ifAlreadyInstalled.enum
                              },
                              message: "must be equal to one of the allowed values"
                            }
                          ], !1;
                        var v = c === r;
                      } else
                        var v = !0;
                      if (v) {
                        if (e.step !== void 0) {
                          let i = e.step;
                          const c = r;
                          if (typeof i != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/step",
                                schemaPath: "#/oneOf/9/properties/step/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          if (i !== "installPlugin")
                            return a.errors = [
                              {
                                instancePath: t + "/step",
                                schemaPath: "#/oneOf/9/properties/step/const",
                                keyword: "const",
                                params: {
                                  allowedValue: "installPlugin"
                                },
                                message: "must be equal to constant"
                              }
                            ], !1;
                          var v = c === r;
                        } else
                          var v = !0;
                        if (v) {
                          if (e.pluginData !== void 0) {
                            let i = e.pluginData;
                            const c = r, A = r;
                            let p = !1;
                            const R = r;
                            re(
                              i,
                              {
                                instancePath: t + "/pluginData",
                                parentData: e,
                                parentDataProperty: "pluginData",
                                rootData: l
                              }
                            ) || (s = s === null ? re.errors : s.concat(
                              re.errors
                            ), r = s.length);
                            var g = R === r;
                            if (p = p || g, !p) {
                              const z = r;
                              he(
                                i,
                                {
                                  instancePath: t + "/pluginData",
                                  parentData: e,
                                  parentDataProperty: "pluginData",
                                  rootData: l
                                }
                              ) || (s = s === null ? he.errors : s.concat(
                                he.errors
                              ), r = s.length);
                              var g = z === r;
                              p = p || g;
                            }
                            if (p)
                              r = A, s !== null && (A ? s.length = A : s = null);
                            else {
                              const z = {
                                instancePath: t + "/pluginData",
                                schemaPath: "#/oneOf/9/properties/pluginData/anyOf",
                                keyword: "anyOf",
                                params: {},
                                message: "must match a schema in anyOf"
                              };
                              return s === null ? s = [
                                z
                              ] : s.push(
                                z
                              ), r++, a.errors = s, !1;
                            }
                            var v = c === r;
                          } else
                            var v = !0;
                          if (v) {
                            if (e.pluginZipFile !== void 0) {
                              const i = r;
                              re(
                                e.pluginZipFile,
                                {
                                  instancePath: t + "/pluginZipFile",
                                  parentData: e,
                                  parentDataProperty: "pluginZipFile",
                                  rootData: l
                                }
                              ) || (s = s === null ? re.errors : s.concat(
                                re.errors
                              ), r = s.length);
                              var v = i === r;
                            } else
                              var v = !0;
                            if (v)
                              if (e.options !== void 0) {
                                let i = e.options;
                                const c = r;
                                if (r === r)
                                  if (i && typeof i == "object" && !Array.isArray(
                                    i
                                  )) {
                                    const R = r;
                                    for (const D in i)
                                      if (!(D === "activate" || D === "activationOptions" || D === "onError" || D === "targetFolderName" || D === "humanReadableName"))
                                        return a.errors = [
                                          {
                                            instancePath: t + "/options",
                                            schemaPath: "#/definitions/InstallPluginOptions/additionalProperties",
                                            keyword: "additionalProperties",
                                            params: {
                                              additionalProperty: D
                                            },
                                            message: "must NOT have additional properties"
                                          }
                                        ], !1;
                                    if (R === r) {
                                      if (i.activate !== void 0) {
                                        const D = r;
                                        if (typeof i.activate != "boolean")
                                          return a.errors = [
                                            {
                                              instancePath: t + "/options/activate",
                                              schemaPath: "#/definitions/InstallPluginOptions/properties/activate/type",
                                              keyword: "type",
                                              params: {
                                                type: "boolean"
                                              },
                                              message: "must be boolean"
                                            }
                                          ], !1;
                                        var w = D === r;
                                      } else
                                        var w = !0;
                                      if (w) {
                                        if (i.activationOptions !== void 0) {
                                          let D = i.activationOptions;
                                          const z = r;
                                          if (r === z && !(D && typeof D == "object" && !Array.isArray(
                                            D
                                          )))
                                            return a.errors = [
                                              {
                                                instancePath: t + "/options/activationOptions",
                                                schemaPath: "#/definitions/InstallPluginOptions/properties/activationOptions/type",
                                                keyword: "type",
                                                params: {
                                                  type: "object"
                                                },
                                                message: "must be object"
                                              }
                                            ], !1;
                                          var w = z === r;
                                        } else
                                          var w = !0;
                                        if (w) {
                                          if (i.onError !== void 0) {
                                            let D = i.onError;
                                            const z = r;
                                            if (typeof D != "string")
                                              return a.errors = [
                                                {
                                                  instancePath: t + "/options/onError",
                                                  schemaPath: "#/definitions/InstallPluginOptions/properties/onError/type",
                                                  keyword: "type",
                                                  params: {
                                                    type: "string"
                                                  },
                                                  message: "must be string"
                                                }
                                              ], !1;
                                            if (!(D === "skip-plugin" || D === "throw"))
                                              return a.errors = [
                                                {
                                                  instancePath: t + "/options/onError",
                                                  schemaPath: "#/definitions/InstallPluginOptions/properties/onError/enum",
                                                  keyword: "enum",
                                                  params: {
                                                    allowedValues: Mi.properties.onError.enum
                                                  },
                                                  message: "must be equal to one of the allowed values"
                                                }
                                              ], !1;
                                            var w = z === r;
                                          } else
                                            var w = !0;
                                          if (w) {
                                            if (i.targetFolderName !== void 0) {
                                              const D = r;
                                              if (typeof i.targetFolderName != "string")
                                                return a.errors = [
                                                  {
                                                    instancePath: t + "/options/targetFolderName",
                                                    schemaPath: "#/definitions/InstallPluginOptions/properties/targetFolderName/type",
                                                    keyword: "type",
                                                    params: {
                                                      type: "string"
                                                    },
                                                    message: "must be string"
                                                  }
                                                ], !1;
                                              var w = D === r;
                                            } else
                                              var w = !0;
                                            if (w)
                                              if (i.humanReadableName !== void 0) {
                                                const D = r;
                                                if (typeof i.humanReadableName != "string")
                                                  return a.errors = [
                                                    {
                                                      instancePath: t + "/options/humanReadableName",
                                                      schemaPath: "#/definitions/InstallPluginOptions/properties/humanReadableName/type",
                                                      keyword: "type",
                                                      params: {
                                                        type: "string"
                                                      },
                                                      message: "must be string"
                                                    }
                                                  ], !1;
                                                var w = D === r;
                                              } else
                                                var w = !0;
                                          }
                                        }
                                      }
                                    }
                                  } else
                                    return a.errors = [
                                      {
                                        instancePath: t + "/options",
                                        schemaPath: "#/definitions/InstallPluginOptions/type",
                                        keyword: "type",
                                        params: {
                                          type: "object"
                                        },
                                        message: "must be object"
                                      }
                                    ], !1;
                                var v = c === r;
                              } else
                                var v = !0;
                          }
                        }
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/9/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "installTheme") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.step === void 0 && (d = "step") || e.themeData === void 0 && (d = "themeData"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/10/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "ifAlreadyInstalled" || i === "step" || i === "themeData" || i === "themeZipFile" || i === "options"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/10/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/10/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/10/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var M = R === r;
                            } else
                              var M = !0;
                            if (M)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/10/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var M = p === r;
                              } else
                                var M = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/10/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var O = c === r;
                    } else
                      var O = !0;
                    if (O) {
                      if (e.ifAlreadyInstalled !== void 0) {
                        let i = e.ifAlreadyInstalled;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/ifAlreadyInstalled",
                              schemaPath: "#/oneOf/10/properties/ifAlreadyInstalled/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (!(i === "overwrite" || i === "skip" || i === "error"))
                          return a.errors = [
                            {
                              instancePath: t + "/ifAlreadyInstalled",
                              schemaPath: "#/oneOf/10/properties/ifAlreadyInstalled/enum",
                              keyword: "enum",
                              params: {
                                allowedValues: ze.oneOf[10].properties.ifAlreadyInstalled.enum
                              },
                              message: "must be equal to one of the allowed values"
                            }
                          ], !1;
                        var O = c === r;
                      } else
                        var O = !0;
                      if (O) {
                        if (e.step !== void 0) {
                          let i = e.step;
                          const c = r;
                          if (typeof i != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/step",
                                schemaPath: "#/oneOf/10/properties/step/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          if (i !== "installTheme")
                            return a.errors = [
                              {
                                instancePath: t + "/step",
                                schemaPath: "#/oneOf/10/properties/step/const",
                                keyword: "const",
                                params: {
                                  allowedValue: "installTheme"
                                },
                                message: "must be equal to constant"
                              }
                            ], !1;
                          var O = c === r;
                        } else
                          var O = !0;
                        if (O) {
                          if (e.themeData !== void 0) {
                            let i = e.themeData;
                            const c = r, A = r;
                            let p = !1;
                            const R = r;
                            re(
                              i,
                              {
                                instancePath: t + "/themeData",
                                parentData: e,
                                parentDataProperty: "themeData",
                                rootData: l
                              }
                            ) || (s = s === null ? re.errors : s.concat(
                              re.errors
                            ), r = s.length);
                            var B = R === r;
                            if (p = p || B, !p) {
                              const z = r;
                              he(
                                i,
                                {
                                  instancePath: t + "/themeData",
                                  parentData: e,
                                  parentDataProperty: "themeData",
                                  rootData: l
                                }
                              ) || (s = s === null ? he.errors : s.concat(
                                he.errors
                              ), r = s.length);
                              var B = z === r;
                              p = p || B;
                            }
                            if (p)
                              r = A, s !== null && (A ? s.length = A : s = null);
                            else {
                              const z = {
                                instancePath: t + "/themeData",
                                schemaPath: "#/oneOf/10/properties/themeData/anyOf",
                                keyword: "anyOf",
                                params: {},
                                message: "must match a schema in anyOf"
                              };
                              return s === null ? s = [
                                z
                              ] : s.push(
                                z
                              ), r++, a.errors = s, !1;
                            }
                            var O = c === r;
                          } else
                            var O = !0;
                          if (O) {
                            if (e.themeZipFile !== void 0) {
                              const i = r;
                              re(
                                e.themeZipFile,
                                {
                                  instancePath: t + "/themeZipFile",
                                  parentData: e,
                                  parentDataProperty: "themeZipFile",
                                  rootData: l
                                }
                              ) || (s = s === null ? re.errors : s.concat(
                                re.errors
                              ), r = s.length);
                              var O = i === r;
                            } else
                              var O = !0;
                            if (O)
                              if (e.options !== void 0) {
                                let i = e.options;
                                const c = r;
                                if (r === r)
                                  if (i && typeof i == "object" && !Array.isArray(
                                    i
                                  )) {
                                    const R = r;
                                    for (const D in i)
                                      if (!(D === "activate" || D === "importStarterContent" || D === "onError" || D === "targetFolderName" || D === "humanReadableName"))
                                        return a.errors = [
                                          {
                                            instancePath: t + "/options",
                                            schemaPath: "#/definitions/InstallThemeOptions/additionalProperties",
                                            keyword: "additionalProperties",
                                            params: {
                                              additionalProperty: D
                                            },
                                            message: "must NOT have additional properties"
                                          }
                                        ], !1;
                                    if (R === r) {
                                      if (i.activate !== void 0) {
                                        const D = r;
                                        if (typeof i.activate != "boolean")
                                          return a.errors = [
                                            {
                                              instancePath: t + "/options/activate",
                                              schemaPath: "#/definitions/InstallThemeOptions/properties/activate/type",
                                              keyword: "type",
                                              params: {
                                                type: "boolean"
                                              },
                                              message: "must be boolean"
                                            }
                                          ], !1;
                                        var F = D === r;
                                      } else
                                        var F = !0;
                                      if (F) {
                                        if (i.importStarterContent !== void 0) {
                                          const D = r;
                                          if (typeof i.importStarterContent != "boolean")
                                            return a.errors = [
                                              {
                                                instancePath: t + "/options/importStarterContent",
                                                schemaPath: "#/definitions/InstallThemeOptions/properties/importStarterContent/type",
                                                keyword: "type",
                                                params: {
                                                  type: "boolean"
                                                },
                                                message: "must be boolean"
                                              }
                                            ], !1;
                                          var F = D === r;
                                        } else
                                          var F = !0;
                                        if (F) {
                                          if (i.onError !== void 0) {
                                            let D = i.onError;
                                            const z = r;
                                            if (typeof D != "string")
                                              return a.errors = [
                                                {
                                                  instancePath: t + "/options/onError",
                                                  schemaPath: "#/definitions/InstallThemeOptions/properties/onError/type",
                                                  keyword: "type",
                                                  params: {
                                                    type: "string"
                                                  },
                                                  message: "must be string"
                                                }
                                              ], !1;
                                            if (!(D === "skip-theme" || D === "throw"))
                                              return a.errors = [
                                                {
                                                  instancePath: t + "/options/onError",
                                                  schemaPath: "#/definitions/InstallThemeOptions/properties/onError/enum",
                                                  keyword: "enum",
                                                  params: {
                                                    allowedValues: Vi.properties.onError.enum
                                                  },
                                                  message: "must be equal to one of the allowed values"
                                                }
                                              ], !1;
                                            var F = z === r;
                                          } else
                                            var F = !0;
                                          if (F) {
                                            if (i.targetFolderName !== void 0) {
                                              const D = r;
                                              if (typeof i.targetFolderName != "string")
                                                return a.errors = [
                                                  {
                                                    instancePath: t + "/options/targetFolderName",
                                                    schemaPath: "#/definitions/InstallThemeOptions/properties/targetFolderName/type",
                                                    keyword: "type",
                                                    params: {
                                                      type: "string"
                                                    },
                                                    message: "must be string"
                                                  }
                                                ], !1;
                                              var F = D === r;
                                            } else
                                              var F = !0;
                                            if (F)
                                              if (i.humanReadableName !== void 0) {
                                                const D = r;
                                                if (typeof i.humanReadableName != "string")
                                                  return a.errors = [
                                                    {
                                                      instancePath: t + "/options/humanReadableName",
                                                      schemaPath: "#/definitions/InstallThemeOptions/properties/humanReadableName/type",
                                                      keyword: "type",
                                                      params: {
                                                        type: "string"
                                                      },
                                                      message: "must be string"
                                                    }
                                                  ], !1;
                                                var F = D === r;
                                              } else
                                                var F = !0;
                                          }
                                        }
                                      }
                                    }
                                  } else
                                    return a.errors = [
                                      {
                                        instancePath: t + "/options",
                                        schemaPath: "#/definitions/InstallThemeOptions/type",
                                        keyword: "type",
                                        params: {
                                          type: "object"
                                        },
                                        message: "must be object"
                                      }
                                    ], !1;
                                var O = c === r;
                              } else
                                var O = !0;
                          }
                        }
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/10/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "login") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/11/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "username" || i === "password"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/11/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/11/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/11/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var x = R === r;
                            } else
                              var x = !0;
                            if (x)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/11/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var x = p === r;
                              } else
                                var x = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/11/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var C = c === r;
                    } else
                      var C = !0;
                    if (C) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/11/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "login")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/11/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "login"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var C = c === r;
                      } else
                        var C = !0;
                      if (C) {
                        if (e.username !== void 0) {
                          const i = r;
                          if (typeof e.username != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/username",
                                schemaPath: "#/oneOf/11/properties/username/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var C = i === r;
                        } else
                          var C = !0;
                        if (C)
                          if (e.password !== void 0) {
                            const i = r;
                            if (typeof e.password != "string")
                              return a.errors = [
                                {
                                  instancePath: t + "/password",
                                  schemaPath: "#/oneOf/11/properties/password/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                }
                              ], !1;
                            var C = i === r;
                          } else
                            var C = !0;
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/11/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "mkdir") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.path === void 0 && (d = "path") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/12/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "path"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/12/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/12/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/12/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var I = R === r;
                            } else
                              var I = !0;
                            if (I)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/12/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var I = p === r;
                              } else
                                var I = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/12/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var ie = c === r;
                    } else
                      var ie = !0;
                    if (ie) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/12/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "mkdir")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/12/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "mkdir"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var ie = c === r;
                      } else
                        var ie = !0;
                      if (ie)
                        if (e.path !== void 0) {
                          const i = r;
                          if (typeof e.path != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/path",
                                schemaPath: "#/oneOf/12/properties/path/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var ie = i === r;
                        } else
                          var ie = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/12/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "mv") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.fromPath === void 0 && (d = "fromPath") || e.step === void 0 && (d = "step") || e.toPath === void 0 && (d = "toPath"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/13/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "fromPath" || i === "toPath"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/13/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/13/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/13/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var L = R === r;
                            } else
                              var L = !0;
                            if (L)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/13/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var L = p === r;
                              } else
                                var L = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/13/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var H = c === r;
                    } else
                      var H = !0;
                    if (H) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/13/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "mv")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/13/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "mv"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var H = c === r;
                      } else
                        var H = !0;
                      if (H) {
                        if (e.fromPath !== void 0) {
                          const i = r;
                          if (typeof e.fromPath != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/fromPath",
                                schemaPath: "#/oneOf/13/properties/fromPath/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var H = i === r;
                        } else
                          var H = !0;
                        if (H)
                          if (e.toPath !== void 0) {
                            const i = r;
                            if (typeof e.toPath != "string")
                              return a.errors = [
                                {
                                  instancePath: t + "/toPath",
                                  schemaPath: "#/oneOf/13/properties/toPath/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                }
                              ], !1;
                            var H = i === r;
                          } else
                            var H = !0;
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/13/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "resetData") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/14/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "contentTypes"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/14/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/14/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/14/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var ee = R === r;
                            } else
                              var ee = !0;
                            if (ee)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/14/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var ee = p === r;
                              } else
                                var ee = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/14/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var V = c === r;
                    } else
                      var V = !0;
                    if (V) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/14/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "resetData")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/14/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "resetData"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var V = c === r;
                      } else
                        var V = !0;
                      if (V)
                        if (e.contentTypes !== void 0) {
                          let i = e.contentTypes;
                          const c = r;
                          if (r === c)
                            if (Array.isArray(
                              i
                            )) {
                              var le = !0;
                              const p = i.length;
                              for (let R = 0; R < p; R++) {
                                let D = i[R];
                                const z = r;
                                if (typeof D != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/contentTypes/" + R,
                                      schemaPath: "#/oneOf/14/properties/contentTypes/items/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                if (!(D === "posts" || D === "pages" || D === "comments"))
                                  return a.errors = [
                                    {
                                      instancePath: t + "/contentTypes/" + R,
                                      schemaPath: "#/oneOf/14/properties/contentTypes/items/enum",
                                      keyword: "enum",
                                      params: {
                                        allowedValues: ze.oneOf[14].properties.contentTypes.items.enum
                                      },
                                      message: "must be equal to one of the allowed values"
                                    }
                                  ], !1;
                                var le = z === r;
                                if (!le)
                                  break;
                              }
                            } else
                              return a.errors = [
                                {
                                  instancePath: t + "/contentTypes",
                                  schemaPath: "#/oneOf/14/properties/contentTypes/type",
                                  keyword: "type",
                                  params: {
                                    type: "array"
                                  },
                                  message: "must be array"
                                }
                              ], !1;
                          var V = c === r;
                        } else
                          var V = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/14/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "request") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.request === void 0 && (d = "request") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/15/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "request"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/15/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/15/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/15/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var fe = R === r;
                            } else
                              var fe = !0;
                            if (fe)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/15/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var fe = p === r;
                              } else
                                var fe = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/15/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var _e = c === r;
                    } else
                      var _e = !0;
                    if (_e) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/15/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "request")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/15/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "request"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var _e = c === r;
                      } else
                        var _e = !0;
                      if (_e)
                        if (e.request !== void 0) {
                          const i = r;
                          Pe(
                            e.request,
                            {
                              instancePath: t + "/request",
                              parentData: e,
                              parentDataProperty: "request",
                              rootData: l
                            }
                          ) || (s = s === null ? Pe.errors : s.concat(
                            Pe.errors
                          ), r = s.length);
                          var _e = i === r;
                        } else
                          var _e = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/15/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "rm") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.path === void 0 && (d = "path") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/16/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "path"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/16/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/16/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/16/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var ir = R === r;
                            } else
                              var ir = !0;
                            if (ir)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/16/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var ir = p === r;
                              } else
                                var ir = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/16/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var Fe = c === r;
                    } else
                      var Fe = !0;
                    if (Fe) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/16/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "rm")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/16/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "rm"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var Fe = c === r;
                      } else
                        var Fe = !0;
                      if (Fe)
                        if (e.path !== void 0) {
                          const i = r;
                          if (typeof e.path != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/path",
                                schemaPath: "#/oneOf/16/properties/path/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var Fe = i === r;
                        } else
                          var Fe = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/16/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "rmdir") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.path === void 0 && (d = "path") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/17/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "path"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/17/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/17/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/17/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var or = R === r;
                            } else
                              var or = !0;
                            if (or)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/17/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var or = p === r;
                              } else
                                var or = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/17/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var Ce = c === r;
                    } else
                      var Ce = !0;
                    if (Ce) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/17/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "rmdir")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/17/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "rmdir"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var Ce = c === r;
                      } else
                        var Ce = !0;
                      if (Ce)
                        if (e.path !== void 0) {
                          const i = r;
                          if (typeof e.path != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/path",
                                schemaPath: "#/oneOf/17/properties/path/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var Ce = i === r;
                        } else
                          var Ce = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/17/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "runPHP") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.code === void 0 && (d = "code") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/18/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "code"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/18/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/18/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/18/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var nr = R === r;
                            } else
                              var nr = !0;
                            if (nr)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/18/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var nr = p === r;
                              } else
                                var nr = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/18/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var Ie = c === r;
                    } else
                      var Ie = !0;
                    if (Ie) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/18/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "runPHP")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/18/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "runPHP"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var Ie = c === r;
                      } else
                        var Ie = !0;
                      if (Ie)
                        if (e.code !== void 0) {
                          let i = e.code;
                          const c = r, A = r;
                          let p = !1;
                          const R = r;
                          if (typeof i != "string") {
                            const z = {
                              instancePath: t + "/code",
                              schemaPath: "#/oneOf/18/properties/code/anyOf/0/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            };
                            s === null ? s = [z] : s.push(z), r++;
                          }
                          var jr = R === r;
                          if (p = p || jr, !p) {
                            const z = r;
                            if (r === z)
                              if (i && typeof i == "object" && !Array.isArray(
                                i
                              )) {
                                let ne;
                                if (i.filename === void 0 && (ne = "filename") || i.content === void 0 && (ne = "content")) {
                                  const ye = {
                                    instancePath: t + "/code",
                                    schemaPath: "#/oneOf/18/properties/code/anyOf/1/required",
                                    keyword: "required",
                                    params: {
                                      missingProperty: ne
                                    },
                                    message: "must have required property '" + ne + "'"
                                  };
                                  s === null ? s = [
                                    ye
                                  ] : s.push(
                                    ye
                                  ), r++;
                                } else {
                                  const ye = r;
                                  for (const se in i)
                                    if (!(se === "filename" || se === "content")) {
                                      const de = {
                                        instancePath: t + "/code",
                                        schemaPath: "#/oneOf/18/properties/code/anyOf/1/additionalProperties",
                                        keyword: "additionalProperties",
                                        params: {
                                          additionalProperty: se
                                        },
                                        message: "must NOT have additional properties"
                                      };
                                      s === null ? s = [
                                        de
                                      ] : s.push(
                                        de
                                      ), r++;
                                      break;
                                    }
                                  if (ye === r) {
                                    if (i.filename !== void 0) {
                                      const se = r;
                                      if (typeof i.filename != "string") {
                                        const de = {
                                          instancePath: t + "/code/filename",
                                          schemaPath: "#/oneOf/18/properties/code/anyOf/1/properties/filename/type",
                                          keyword: "type",
                                          params: {
                                            type: "string"
                                          },
                                          message: "must be string"
                                        };
                                        s === null ? s = [
                                          de
                                        ] : s.push(
                                          de
                                        ), r++;
                                      }
                                      var ar = se === r;
                                    } else
                                      var ar = !0;
                                    if (ar)
                                      if (i.content !== void 0) {
                                        const se = r;
                                        if (typeof i.content != "string") {
                                          const Y = {
                                            instancePath: t + "/code/content",
                                            schemaPath: "#/oneOf/18/properties/code/anyOf/1/properties/content/type",
                                            keyword: "type",
                                            params: {
                                              type: "string"
                                            },
                                            message: "must be string"
                                          };
                                          s === null ? s = [
                                            Y
                                          ] : s.push(
                                            Y
                                          ), r++;
                                        }
                                        var ar = se === r;
                                      } else
                                        var ar = !0;
                                  }
                                }
                              } else {
                                const ne = {
                                  instancePath: t + "/code",
                                  schemaPath: "#/oneOf/18/properties/code/anyOf/1/type",
                                  keyword: "type",
                                  params: {
                                    type: "object"
                                  },
                                  message: "must be object"
                                };
                                s === null ? s = [
                                  ne
                                ] : s.push(
                                  ne
                                ), r++;
                              }
                            var jr = z === r;
                            p = p || jr;
                          }
                          if (p)
                            r = A, s !== null && (A ? s.length = A : s = null);
                          else {
                            const z = {
                              instancePath: t + "/code",
                              schemaPath: "#/oneOf/18/properties/code/anyOf",
                              keyword: "anyOf",
                              params: {},
                              message: "must match a schema in anyOf"
                            };
                            return s === null ? s = [z] : s.push(z), r++, a.errors = s, !1;
                          }
                          var Ie = c === r;
                        } else
                          var Ie = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/18/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "runPHPWithOptions") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.options === void 0 && (d = "options") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/19/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "options"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/19/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/19/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/19/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var pr = R === r;
                            } else
                              var pr = !0;
                            if (pr)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/19/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var pr = p === r;
                              } else
                                var pr = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/19/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var Ue = c === r;
                    } else
                      var Ue = !0;
                    if (Ue) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/19/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "runPHPWithOptions")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/19/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "runPHPWithOptions"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var Ue = c === r;
                      } else
                        var Ue = !0;
                      if (Ue)
                        if (e.options !== void 0) {
                          const i = r;
                          pe(
                            e.options,
                            {
                              instancePath: t + "/options",
                              parentData: e,
                              parentDataProperty: "options",
                              rootData: l
                            }
                          ) || (s = s === null ? pe.errors : s.concat(
                            pe.errors
                          ), r = s.length);
                          var Ue = i === r;
                        } else
                          var Ue = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/19/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "runWpInstallationWizard") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.options === void 0 && (d = "options") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/20/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "options"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/20/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/20/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/20/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var lr = R === r;
                            } else
                              var lr = !0;
                            if (lr)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/20/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var lr = p === r;
                              } else
                                var lr = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/20/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var We = c === r;
                    } else
                      var We = !0;
                    if (We) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/20/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "runWpInstallationWizard")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/20/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "runWpInstallationWizard"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var We = c === r;
                      } else
                        var We = !0;
                      if (We)
                        if (e.options !== void 0) {
                          let i = e.options;
                          const c = r;
                          if (r === r)
                            if (i && typeof i == "object" && !Array.isArray(
                              i
                            )) {
                              const R = r;
                              for (const D in i)
                                if (!(D === "adminUsername" || D === "adminPassword"))
                                  return a.errors = [
                                    {
                                      instancePath: t + "/options",
                                      schemaPath: "#/definitions/WordPressInstallationOptions/additionalProperties",
                                      keyword: "additionalProperties",
                                      params: {
                                        additionalProperty: D
                                      },
                                      message: "must NOT have additional properties"
                                    }
                                  ], !1;
                              if (R === r) {
                                if (i.adminUsername !== void 0) {
                                  const D = r;
                                  if (typeof i.adminUsername != "string")
                                    return a.errors = [
                                      {
                                        instancePath: t + "/options/adminUsername",
                                        schemaPath: "#/definitions/WordPressInstallationOptions/properties/adminUsername/type",
                                        keyword: "type",
                                        params: {
                                          type: "string"
                                        },
                                        message: "must be string"
                                      }
                                    ], !1;
                                  var ur = D === r;
                                } else
                                  var ur = !0;
                                if (ur)
                                  if (i.adminPassword !== void 0) {
                                    const D = r;
                                    if (typeof i.adminPassword != "string")
                                      return a.errors = [
                                        {
                                          instancePath: t + "/options/adminPassword",
                                          schemaPath: "#/definitions/WordPressInstallationOptions/properties/adminPassword/type",
                                          keyword: "type",
                                          params: {
                                            type: "string"
                                          },
                                          message: "must be string"
                                        }
                                      ], !1;
                                    var ur = D === r;
                                  } else
                                    var ur = !0;
                              }
                            } else
                              return a.errors = [
                                {
                                  instancePath: t + "/options",
                                  schemaPath: "#/definitions/WordPressInstallationOptions/type",
                                  keyword: "type",
                                  params: {
                                    type: "object"
                                  },
                                  message: "must be object"
                                }
                              ], !1;
                          var We = c === r;
                        } else
                          var We = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/20/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "runSql") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.sql === void 0 && (d = "sql") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/21/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "sql"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/21/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/21/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/21/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var fr = R === r;
                            } else
                              var fr = !0;
                            if (fr)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/21/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var fr = p === r;
                              } else
                                var fr = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/21/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var De = c === r;
                    } else
                      var De = !0;
                    if (De) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/21/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "runSql")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/21/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "runSql"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var De = c === r;
                      } else
                        var De = !0;
                      if (De)
                        if (e.sql !== void 0) {
                          const i = r;
                          re(e.sql, {
                            instancePath: t + "/sql",
                            parentData: e,
                            parentDataProperty: "sql",
                            rootData: l
                          }) || (s = s === null ? re.errors : s.concat(
                            re.errors
                          ), r = s.length);
                          var De = i === r;
                        } else
                          var De = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/21/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "setSiteOptions") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.options === void 0 && (d = "options") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/22/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "options"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/22/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/22/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/22/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var cr = R === r;
                            } else
                              var cr = !0;
                            if (cr)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/22/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var cr = p === r;
                              } else
                                var cr = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/22/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var Be = c === r;
                    } else
                      var Be = !0;
                    if (Be) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/22/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "setSiteOptions")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/22/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "setSiteOptions"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var Be = c === r;
                      } else
                        var Be = !0;
                      if (Be)
                        if (e.options !== void 0) {
                          let i = e.options;
                          const c = r;
                          if (r === c && !(i && typeof i == "object" && !Array.isArray(
                            i
                          )))
                            return a.errors = [
                              {
                                instancePath: t + "/options",
                                schemaPath: "#/oneOf/22/properties/options/type",
                                keyword: "type",
                                params: {
                                  type: "object"
                                },
                                message: "must be object"
                              }
                            ], !1;
                          var Be = c === r;
                        } else
                          var Be = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/22/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "unzip") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.extractToPath === void 0 && (d = "extractToPath") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/23/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "zipFile" || i === "zipPath" || i === "extractToPath"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/23/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/23/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/23/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var dr = R === r;
                            } else
                              var dr = !0;
                            if (dr)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/23/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var dr = p === r;
                              } else
                                var dr = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/23/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var we = c === r;
                    } else
                      var we = !0;
                    if (we) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/23/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "unzip")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/23/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "unzip"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var we = c === r;
                      } else
                        var we = !0;
                      if (we) {
                        if (e.zipFile !== void 0) {
                          const i = r;
                          re(
                            e.zipFile,
                            {
                              instancePath: t + "/zipFile",
                              parentData: e,
                              parentDataProperty: "zipFile",
                              rootData: l
                            }
                          ) || (s = s === null ? re.errors : s.concat(
                            re.errors
                          ), r = s.length);
                          var we = i === r;
                        } else
                          var we = !0;
                        if (we) {
                          if (e.zipPath !== void 0) {
                            const i = r;
                            if (typeof e.zipPath != "string")
                              return a.errors = [
                                {
                                  instancePath: t + "/zipPath",
                                  schemaPath: "#/oneOf/23/properties/zipPath/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                }
                              ], !1;
                            var we = i === r;
                          } else
                            var we = !0;
                          if (we)
                            if (e.extractToPath !== void 0) {
                              const i = r;
                              if (typeof e.extractToPath != "string")
                                return a.errors = [
                                  {
                                    instancePath: t + "/extractToPath",
                                    schemaPath: "#/oneOf/23/properties/extractToPath/type",
                                    keyword: "type",
                                    params: {
                                      type: "string"
                                    },
                                    message: "must be string"
                                  }
                                ], !1;
                              var we = i === r;
                            } else
                              var we = !0;
                        }
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/23/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "updateUserMeta") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.meta === void 0 && (d = "meta") || e.step === void 0 && (d = "step") || e.userId === void 0 && (d = "userId"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/24/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "meta" || i === "userId"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/24/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/24/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/24/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var mr = R === r;
                            } else
                              var mr = !0;
                            if (mr)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/24/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var mr = p === r;
                              } else
                                var mr = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/24/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var Te = c === r;
                    } else
                      var Te = !0;
                    if (Te) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/24/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "updateUserMeta")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/24/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "updateUserMeta"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var Te = c === r;
                      } else
                        var Te = !0;
                      if (Te) {
                        if (e.meta !== void 0) {
                          let i = e.meta;
                          const c = r;
                          if (r === c && !(i && typeof i == "object" && !Array.isArray(
                            i
                          )))
                            return a.errors = [
                              {
                                instancePath: t + "/meta",
                                schemaPath: "#/oneOf/24/properties/meta/type",
                                keyword: "type",
                                params: {
                                  type: "object"
                                },
                                message: "must be object"
                              }
                            ], !1;
                          var Te = c === r;
                        } else
                          var Te = !0;
                        if (Te)
                          if (e.userId !== void 0) {
                            let i = e.userId;
                            const c = r;
                            if (!(typeof i == "number" && isFinite(
                              i
                            )))
                              return a.errors = [
                                {
                                  instancePath: t + "/userId",
                                  schemaPath: "#/oneOf/24/properties/userId/type",
                                  keyword: "type",
                                  params: {
                                    type: "number"
                                  },
                                  message: "must be number"
                                }
                              ], !1;
                            var Te = c === r;
                          } else
                            var Te = !0;
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/24/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "writeFile") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.data === void 0 && (d = "data") || e.path === void 0 && (d = "path") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/25/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "path" || i === "data"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/25/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/25/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/25/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var yr = R === r;
                            } else
                              var yr = !0;
                            if (yr)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/25/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var yr = p === r;
                              } else
                                var yr = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/25/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var Re = c === r;
                    } else
                      var Re = !0;
                    if (Re) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/25/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "writeFile")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/25/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "writeFile"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var Re = c === r;
                      } else
                        var Re = !0;
                      if (Re) {
                        if (e.path !== void 0) {
                          const i = r;
                          if (typeof e.path != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/path",
                                schemaPath: "#/oneOf/25/properties/path/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var Re = i === r;
                        } else
                          var Re = !0;
                        if (Re)
                          if (e.data !== void 0) {
                            let i = e.data;
                            const c = r, A = r;
                            let p = !1;
                            const R = r;
                            re(
                              i,
                              {
                                instancePath: t + "/data",
                                parentData: e,
                                parentDataProperty: "data",
                                rootData: l
                              }
                            ) || (s = s === null ? re.errors : s.concat(
                              re.errors
                            ), r = s.length);
                            var He = R === r;
                            if (p = p || He, !p) {
                              const z = r;
                              if (typeof i != "string") {
                                const ne = {
                                  instancePath: t + "/data",
                                  schemaPath: "#/oneOf/25/properties/data/anyOf/1/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                };
                                s === null ? s = [
                                  ne
                                ] : s.push(
                                  ne
                                ), r++;
                              }
                              var He = z === r;
                              if (p = p || He, !p) {
                                const ne = r;
                                if (r === ne)
                                  if (i && typeof i == "object" && !Array.isArray(
                                    i
                                  )) {
                                    let se;
                                    if (i.BYTES_PER_ELEMENT === void 0 && (se = "BYTES_PER_ELEMENT") || i.buffer === void 0 && (se = "buffer") || i.byteLength === void 0 && (se = "byteLength") || i.byteOffset === void 0 && (se = "byteOffset") || i.length === void 0 && (se = "length")) {
                                      const de = {
                                        instancePath: t + "/data",
                                        schemaPath: "#/oneOf/25/properties/data/anyOf/2/required",
                                        keyword: "required",
                                        params: {
                                          missingProperty: se
                                        },
                                        message: "must have required property '" + se + "'"
                                      };
                                      s === null ? s = [
                                        de
                                      ] : s.push(
                                        de
                                      ), r++;
                                    } else {
                                      const de = r;
                                      for (const Y in i)
                                        if (!(Y === "BYTES_PER_ELEMENT" || Y === "buffer" || Y === "byteLength" || Y === "byteOffset" || Y === "length")) {
                                          let ve = i[Y];
                                          const wr = r;
                                          if (!(typeof ve == "number" && isFinite(
                                            ve
                                          ))) {
                                            const ue = {
                                              instancePath: t + "/data/" + Y.replace(
                                                /~/g,
                                                "~0"
                                              ).replace(
                                                /\//g,
                                                "~1"
                                              ),
                                              schemaPath: "#/oneOf/25/properties/data/anyOf/2/additionalProperties/type",
                                              keyword: "type",
                                              params: {
                                                type: "number"
                                              },
                                              message: "must be number"
                                            };
                                            s === null ? s = [
                                              ue
                                            ] : s.push(
                                              ue
                                            ), r++;
                                          }
                                          var ss = wr === r;
                                          if (!ss)
                                            break;
                                        }
                                      if (de === r) {
                                        if (i.BYTES_PER_ELEMENT !== void 0) {
                                          let Y = i.BYTES_PER_ELEMENT;
                                          const ve = r;
                                          if (!(typeof Y == "number" && isFinite(
                                            Y
                                          ))) {
                                            const wr = {
                                              instancePath: t + "/data/BYTES_PER_ELEMENT",
                                              schemaPath: "#/oneOf/25/properties/data/anyOf/2/properties/BYTES_PER_ELEMENT/type",
                                              keyword: "type",
                                              params: {
                                                type: "number"
                                              },
                                              message: "must be number"
                                            };
                                            s === null ? s = [
                                              wr
                                            ] : s.push(
                                              wr
                                            ), r++;
                                          }
                                          var be = ve === r;
                                        } else
                                          var be = !0;
                                        if (be) {
                                          if (i.buffer !== void 0) {
                                            let Y = i.buffer;
                                            const ve = r;
                                            if (r === ve)
                                              if (Y && typeof Y == "object" && !Array.isArray(
                                                Y
                                              )) {
                                                let ue;
                                                if (Y.byteLength === void 0 && (ue = "byteLength")) {
                                                  const br = {
                                                    instancePath: t + "/data/buffer",
                                                    schemaPath: "#/oneOf/25/properties/data/anyOf/2/properties/buffer/required",
                                                    keyword: "required",
                                                    params: {
                                                      missingProperty: ue
                                                    },
                                                    message: "must have required property '" + ue + "'"
                                                  };
                                                  s === null ? s = [
                                                    br
                                                  ] : s.push(
                                                    br
                                                  ), r++;
                                                } else {
                                                  const br = r;
                                                  for (const Ye in Y)
                                                    if (Ye !== "byteLength") {
                                                      const Je = {
                                                        instancePath: t + "/data/buffer",
                                                        schemaPath: "#/oneOf/25/properties/data/anyOf/2/properties/buffer/additionalProperties",
                                                        keyword: "additionalProperties",
                                                        params: {
                                                          additionalProperty: Ye
                                                        },
                                                        message: "must NOT have additional properties"
                                                      };
                                                      s === null ? s = [
                                                        Je
                                                      ] : s.push(
                                                        Je
                                                      ), r++;
                                                      break;
                                                    }
                                                  if (br === r && Y.byteLength !== void 0) {
                                                    let Ye = Y.byteLength;
                                                    if (!(typeof Ye == "number" && isFinite(
                                                      Ye
                                                    ))) {
                                                      const Je = {
                                                        instancePath: t + "/data/buffer/byteLength",
                                                        schemaPath: "#/oneOf/25/properties/data/anyOf/2/properties/buffer/properties/byteLength/type",
                                                        keyword: "type",
                                                        params: {
                                                          type: "number"
                                                        },
                                                        message: "must be number"
                                                      };
                                                      s === null ? s = [
                                                        Je
                                                      ] : s.push(
                                                        Je
                                                      ), r++;
                                                    }
                                                  }
                                                }
                                              } else {
                                                const ue = {
                                                  instancePath: t + "/data/buffer",
                                                  schemaPath: "#/oneOf/25/properties/data/anyOf/2/properties/buffer/type",
                                                  keyword: "type",
                                                  params: {
                                                    type: "object"
                                                  },
                                                  message: "must be object"
                                                };
                                                s === null ? s = [
                                                  ue
                                                ] : s.push(
                                                  ue
                                                ), r++;
                                              }
                                            var be = ve === r;
                                          } else
                                            var be = !0;
                                          if (be) {
                                            if (i.byteLength !== void 0) {
                                              let Y = i.byteLength;
                                              const ve = r;
                                              if (!(typeof Y == "number" && isFinite(
                                                Y
                                              ))) {
                                                const ue = {
                                                  instancePath: t + "/data/byteLength",
                                                  schemaPath: "#/oneOf/25/properties/data/anyOf/2/properties/byteLength/type",
                                                  keyword: "type",
                                                  params: {
                                                    type: "number"
                                                  },
                                                  message: "must be number"
                                                };
                                                s === null ? s = [
                                                  ue
                                                ] : s.push(
                                                  ue
                                                ), r++;
                                              }
                                              var be = ve === r;
                                            } else
                                              var be = !0;
                                            if (be) {
                                              if (i.byteOffset !== void 0) {
                                                let Y = i.byteOffset;
                                                const ve = r;
                                                if (!(typeof Y == "number" && isFinite(
                                                  Y
                                                ))) {
                                                  const ue = {
                                                    instancePath: t + "/data/byteOffset",
                                                    schemaPath: "#/oneOf/25/properties/data/anyOf/2/properties/byteOffset/type",
                                                    keyword: "type",
                                                    params: {
                                                      type: "number"
                                                    },
                                                    message: "must be number"
                                                  };
                                                  s === null ? s = [
                                                    ue
                                                  ] : s.push(
                                                    ue
                                                  ), r++;
                                                }
                                                var be = ve === r;
                                              } else
                                                var be = !0;
                                              if (be)
                                                if (i.length !== void 0) {
                                                  let Y = i.length;
                                                  const ve = r;
                                                  if (!(typeof Y == "number" && isFinite(
                                                    Y
                                                  ))) {
                                                    const ue = {
                                                      instancePath: t + "/data/length",
                                                      schemaPath: "#/oneOf/25/properties/data/anyOf/2/properties/length/type",
                                                      keyword: "type",
                                                      params: {
                                                        type: "number"
                                                      },
                                                      message: "must be number"
                                                    };
                                                    s === null ? s = [
                                                      ue
                                                    ] : s.push(
                                                      ue
                                                    ), r++;
                                                  }
                                                  var be = ve === r;
                                                } else
                                                  var be = !0;
                                            }
                                          }
                                        }
                                      }
                                    }
                                  } else {
                                    const se = {
                                      instancePath: t + "/data",
                                      schemaPath: "#/oneOf/25/properties/data/anyOf/2/type",
                                      keyword: "type",
                                      params: {
                                        type: "object"
                                      },
                                      message: "must be object"
                                    };
                                    s === null ? s = [
                                      se
                                    ] : s.push(
                                      se
                                    ), r++;
                                  }
                                var He = ne === r;
                                p = p || He;
                              }
                            }
                            if (p)
                              r = A, s !== null && (A ? s.length = A : s = null);
                            else {
                              const z = {
                                instancePath: t + "/data",
                                schemaPath: "#/oneOf/25/properties/data/anyOf",
                                keyword: "anyOf",
                                params: {},
                                message: "must match a schema in anyOf"
                              };
                              return s === null ? s = [
                                z
                              ] : s.push(
                                z
                              ), r++, a.errors = s, !1;
                            }
                            var Re = c === r;
                          } else
                            var Re = !0;
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/25/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "writeFiles") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.filesTree === void 0 && (d = "filesTree") || e.step === void 0 && (d = "step") || e.writeToPath === void 0 && (d = "writeToPath"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/26/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "writeToPath" || i === "filesTree"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/26/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/26/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/26/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var hr = R === r;
                            } else
                              var hr = !0;
                            if (hr)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/26/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var hr = p === r;
                              } else
                                var hr = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/26/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var Se = c === r;
                    } else
                      var Se = !0;
                    if (Se) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/26/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "writeFiles")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/26/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "writeFiles"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var Se = c === r;
                      } else
                        var Se = !0;
                      if (Se) {
                        if (e.writeToPath !== void 0) {
                          const i = r;
                          if (typeof e.writeToPath != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/writeToPath",
                                schemaPath: "#/oneOf/26/properties/writeToPath/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var Se = i === r;
                        } else
                          var Se = !0;
                        if (Se)
                          if (e.filesTree !== void 0) {
                            let i = e.filesTree;
                            const c = r, A = r;
                            let p = !1;
                            const R = r;
                            he(
                              i,
                              {
                                instancePath: t + "/filesTree",
                                parentData: e,
                                parentDataProperty: "filesTree",
                                rootData: l
                              }
                            ) || (s = s === null ? he.errors : s.concat(
                              he.errors
                            ), r = s.length);
                            var qr = R === r;
                            if (p = p || qr, !p) {
                              const z = r;
                              if (r === z)
                                if (i && typeof i == "object" && !Array.isArray(
                                  i
                                )) {
                                  let ne;
                                  if (i.files === void 0 && (ne = "files") || i.name === void 0 && (ne = "name")) {
                                    const ye = {
                                      instancePath: t + "/filesTree",
                                      schemaPath: "#/oneOf/26/properties/filesTree/anyOf/1/required",
                                      keyword: "required",
                                      params: {
                                        missingProperty: ne
                                      },
                                      message: "must have required property '" + ne + "'"
                                    };
                                    s === null ? s = [
                                      ye
                                    ] : s.push(
                                      ye
                                    ), r++;
                                  } else {
                                    const ye = r;
                                    for (const se in i)
                                      if (!(se === "resource" || se === "files" || se === "name")) {
                                        const de = {
                                          instancePath: t + "/filesTree",
                                          schemaPath: "#/oneOf/26/properties/filesTree/anyOf/1/additionalProperties",
                                          keyword: "additionalProperties",
                                          params: {
                                            additionalProperty: se
                                          },
                                          message: "must NOT have additional properties"
                                        };
                                        s === null ? s = [
                                          de
                                        ] : s.push(
                                          de
                                        ), r++;
                                        break;
                                      }
                                    if (ye === r) {
                                      if (i.resource !== void 0) {
                                        let se = i.resource;
                                        const de = r;
                                        if (typeof se != "string") {
                                          const Y = {
                                            instancePath: t + "/filesTree/resource",
                                            schemaPath: "#/oneOf/26/properties/filesTree/anyOf/1/properties/resource/type",
                                            keyword: "type",
                                            params: {
                                              type: "string"
                                            },
                                            message: "must be string"
                                          };
                                          s === null ? s = [
                                            Y
                                          ] : s.push(
                                            Y
                                          ), r++;
                                        }
                                        if (se !== "literal:directory") {
                                          const Y = {
                                            instancePath: t + "/filesTree/resource",
                                            schemaPath: "#/oneOf/26/properties/filesTree/anyOf/1/properties/resource/const",
                                            keyword: "const",
                                            params: {
                                              allowedValue: "literal:directory"
                                            },
                                            message: "must be equal to constant"
                                          };
                                          s === null ? s = [
                                            Y
                                          ] : s.push(
                                            Y
                                          ), r++;
                                        }
                                        var Me = de === r;
                                      } else
                                        var Me = !0;
                                      if (Me) {
                                        if (i.files !== void 0) {
                                          const se = r;
                                          qe(
                                            i.files,
                                            {
                                              instancePath: t + "/filesTree/files",
                                              parentData: i,
                                              parentDataProperty: "files",
                                              rootData: l
                                            }
                                          ) || (s = s === null ? qe.errors : s.concat(
                                            qe.errors
                                          ), r = s.length);
                                          var Me = se === r;
                                        } else
                                          var Me = !0;
                                        if (Me)
                                          if (i.name !== void 0) {
                                            const se = r;
                                            if (typeof i.name != "string") {
                                              const Y = {
                                                instancePath: t + "/filesTree/name",
                                                schemaPath: "#/oneOf/26/properties/filesTree/anyOf/1/properties/name/type",
                                                keyword: "type",
                                                params: {
                                                  type: "string"
                                                },
                                                message: "must be string"
                                              };
                                              s === null ? s = [
                                                Y
                                              ] : s.push(
                                                Y
                                              ), r++;
                                            }
                                            var Me = se === r;
                                          } else
                                            var Me = !0;
                                      }
                                    }
                                  }
                                } else {
                                  const ne = {
                                    instancePath: t + "/filesTree",
                                    schemaPath: "#/oneOf/26/properties/filesTree/anyOf/1/type",
                                    keyword: "type",
                                    params: {
                                      type: "object"
                                    },
                                    message: "must be object"
                                  };
                                  s === null ? s = [
                                    ne
                                  ] : s.push(
                                    ne
                                  ), r++;
                                }
                              var qr = z === r;
                              p = p || qr;
                            }
                            if (p)
                              r = A, s !== null && (A ? s.length = A : s = null);
                            else {
                              const z = {
                                instancePath: t + "/filesTree",
                                schemaPath: "#/oneOf/26/properties/filesTree/anyOf",
                                keyword: "anyOf",
                                params: {},
                                message: "must match a schema in anyOf"
                              };
                              return s === null ? s = [
                                z
                              ] : s.push(
                                z
                              ), r++, a.errors = s, !1;
                            }
                            var Se = c === r;
                          } else
                            var Se = !0;
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/26/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "wp-cli") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.command === void 0 && (d = "command") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/27/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "command" || i === "wpCliPath"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/27/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/27/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/27/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var gr = R === r;
                            } else
                              var gr = !0;
                            if (gr)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/27/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var gr = p === r;
                              } else
                                var gr = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/27/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var Ae = c === r;
                    } else
                      var Ae = !0;
                    if (Ae) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/27/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "wp-cli")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/27/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "wp-cli"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var Ae = c === r;
                      } else
                        var Ae = !0;
                      if (Ae) {
                        if (e.command !== void 0) {
                          let i = e.command;
                          const c = r, A = r;
                          let p = !1;
                          const R = r;
                          if (typeof i != "string") {
                            const z = {
                              instancePath: t + "/command",
                              schemaPath: "#/oneOf/27/properties/command/anyOf/0/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            };
                            s === null ? s = [z] : s.push(z), r++;
                          }
                          var Lr = R === r;
                          if (p = p || Lr, !p) {
                            const z = r;
                            if (r === z)
                              if (Array.isArray(
                                i
                              )) {
                                var ct = !0;
                                const ne = i.length;
                                for (let ye = 0; ye < ne; ye++) {
                                  const se = r;
                                  if (typeof i[ye] != "string") {
                                    const Y = {
                                      instancePath: t + "/command/" + ye,
                                      schemaPath: "#/oneOf/27/properties/command/anyOf/1/items/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    };
                                    s === null ? s = [
                                      Y
                                    ] : s.push(
                                      Y
                                    ), r++;
                                  }
                                  var ct = se === r;
                                  if (!ct)
                                    break;
                                }
                              } else {
                                const ne = {
                                  instancePath: t + "/command",
                                  schemaPath: "#/oneOf/27/properties/command/anyOf/1/type",
                                  keyword: "type",
                                  params: {
                                    type: "array"
                                  },
                                  message: "must be array"
                                };
                                s === null ? s = [
                                  ne
                                ] : s.push(
                                  ne
                                ), r++;
                              }
                            var Lr = z === r;
                            p = p || Lr;
                          }
                          if (p)
                            r = A, s !== null && (A ? s.length = A : s = null);
                          else {
                            const z = {
                              instancePath: t + "/command",
                              schemaPath: "#/oneOf/27/properties/command/anyOf",
                              keyword: "anyOf",
                              params: {},
                              message: "must match a schema in anyOf"
                            };
                            return s === null ? s = [z] : s.push(z), r++, a.errors = s, !1;
                          }
                          var Ae = c === r;
                        } else
                          var Ae = !0;
                        if (Ae)
                          if (e.wpCliPath !== void 0) {
                            const i = r;
                            if (typeof e.wpCliPath != "string")
                              return a.errors = [
                                {
                                  instancePath: t + "/wpCliPath",
                                  schemaPath: "#/oneOf/27/properties/wpCliPath/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                }
                              ], !1;
                            var Ae = i === r;
                          } else
                            var Ae = !0;
                      }
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/27/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else if (te === "setSiteLanguage") {
            if (r === r)
              if (e && typeof e == "object" && !Array.isArray(e)) {
                let d;
                if (e.language === void 0 && (d = "language") || e.step === void 0 && (d = "step"))
                  return a.errors = [
                    {
                      instancePath: t,
                      schemaPath: "#/oneOf/28/required",
                      keyword: "required",
                      params: {
                        missingProperty: d
                      },
                      message: "must have required property '" + d + "'"
                    }
                  ], !1;
                {
                  const U = r;
                  for (const i in e)
                    if (!(i === "progress" || i === "step" || i === "language"))
                      return a.errors = [
                        {
                          instancePath: t,
                          schemaPath: "#/oneOf/28/additionalProperties",
                          keyword: "additionalProperties",
                          params: {
                            additionalProperty: i
                          },
                          message: "must NOT have additional properties"
                        }
                      ], !1;
                  if (U === r) {
                    if (e.progress !== void 0) {
                      let i = e.progress;
                      const c = r;
                      if (r === c)
                        if (i && typeof i == "object" && !Array.isArray(i)) {
                          const A = r;
                          for (const p in i)
                            if (!(p === "weight" || p === "caption"))
                              return a.errors = [
                                {
                                  instancePath: t + "/progress",
                                  schemaPath: "#/oneOf/28/properties/progress/additionalProperties",
                                  keyword: "additionalProperties",
                                  params: {
                                    additionalProperty: p
                                  },
                                  message: "must NOT have additional properties"
                                }
                              ], !1;
                          if (A === r) {
                            if (i.weight !== void 0) {
                              let p = i.weight;
                              const R = r;
                              if (!(typeof p == "number" && isFinite(
                                p
                              )))
                                return a.errors = [
                                  {
                                    instancePath: t + "/progress/weight",
                                    schemaPath: "#/oneOf/28/properties/progress/properties/weight/type",
                                    keyword: "type",
                                    params: {
                                      type: "number"
                                    },
                                    message: "must be number"
                                  }
                                ], !1;
                              var _r = R === r;
                            } else
                              var _r = !0;
                            if (_r)
                              if (i.caption !== void 0) {
                                const p = r;
                                if (typeof i.caption != "string")
                                  return a.errors = [
                                    {
                                      instancePath: t + "/progress/caption",
                                      schemaPath: "#/oneOf/28/properties/progress/properties/caption/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var _r = p === r;
                              } else
                                var _r = !0;
                          }
                        } else
                          return a.errors = [
                            {
                              instancePath: t + "/progress",
                              schemaPath: "#/oneOf/28/properties/progress/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var Ve = c === r;
                    } else
                      var Ve = !0;
                    if (Ve) {
                      if (e.step !== void 0) {
                        let i = e.step;
                        const c = r;
                        if (typeof i != "string")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/28/properties/step/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        if (i !== "setSiteLanguage")
                          return a.errors = [
                            {
                              instancePath: t + "/step",
                              schemaPath: "#/oneOf/28/properties/step/const",
                              keyword: "const",
                              params: {
                                allowedValue: "setSiteLanguage"
                              },
                              message: "must be equal to constant"
                            }
                          ], !1;
                        var Ve = c === r;
                      } else
                        var Ve = !0;
                      if (Ve)
                        if (e.language !== void 0) {
                          const i = r;
                          if (typeof e.language != "string")
                            return a.errors = [
                              {
                                instancePath: t + "/language",
                                schemaPath: "#/oneOf/28/properties/language/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var Ve = i === r;
                        } else
                          var Ve = !0;
                    }
                  }
                }
              } else
                return a.errors = [
                  {
                    instancePath: t,
                    schemaPath: "#/oneOf/28/type",
                    keyword: "type",
                    params: { type: "object" },
                    message: "must be object"
                  }
                ], !1;
          } else
            return a.errors = [
              {
                instancePath: t,
                schemaPath: "#/discriminator",
                keyword: "discriminator",
                params: {
                  error: "mapping",
                  tag: "step",
                  tagValue: te
                },
                message: 'value of tag "step" must be in oneOf'
              }
            ], !1;
        else
          return a.errors = [
            {
              instancePath: t,
              schemaPath: "#/discriminator",
              keyword: "discriminator",
              params: {
                error: "tag",
                tag: "step",
                tagValue: te
              },
              message: 'tag "step" must be string'
            }
          ], !1;
      }
    } else
      return a.errors = [
        {
          instancePath: t,
          schemaPath: "#/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object"
        }
      ], !1;
  return a.errors = s, r === 0;
}
function Z(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  if (r === 0)
    if (e && typeof e == "object" && !Array.isArray(e)) {
      const Q = r;
      for (const b in e)
        if (!tt.call(Ci.properties, b))
          return Z.errors = [
            {
              instancePath: t,
              schemaPath: "#/additionalProperties",
              keyword: "additionalProperties",
              params: { additionalProperty: b },
              message: "must NOT have additional properties"
            }
          ], !1;
      if (Q === r) {
        if (e.landingPage !== void 0) {
          const b = r;
          if (typeof e.landingPage != "string")
            return Z.errors = [
              {
                instancePath: t + "/landingPage",
                schemaPath: "#/properties/landingPage/type",
                keyword: "type",
                params: { type: "string" },
                message: "must be string"
              }
            ], !1;
          var u = b === r;
        } else
          var u = !0;
        if (u) {
          if (e.description !== void 0) {
            const b = r;
            if (typeof e.description != "string")
              return Z.errors = [
                {
                  instancePath: t + "/description",
                  schemaPath: "#/properties/description/type",
                  keyword: "type",
                  params: { type: "string" },
                  message: "must be string"
                }
              ], !1;
            var u = b === r;
          } else
            var u = !0;
          if (u) {
            if (e.meta !== void 0) {
              let b = e.meta;
              const S = r;
              if (r === S)
                if (b && typeof b == "object" && !Array.isArray(b)) {
                  let T;
                  if (b.title === void 0 && (T = "title") || b.author === void 0 && (T = "author"))
                    return Z.errors = [
                      {
                        instancePath: t + "/meta",
                        schemaPath: "#/properties/meta/required",
                        keyword: "required",
                        params: {
                          missingProperty: T
                        },
                        message: "must have required property '" + T + "'"
                      }
                    ], !1;
                  {
                    const v = r;
                    for (const g in b)
                      if (!(g === "title" || g === "description" || g === "author" || g === "categories"))
                        return Z.errors = [
                          {
                            instancePath: t + "/meta",
                            schemaPath: "#/properties/meta/additionalProperties",
                            keyword: "additionalProperties",
                            params: {
                              additionalProperty: g
                            },
                            message: "must NOT have additional properties"
                          }
                        ], !1;
                    if (v === r) {
                      if (b.title !== void 0) {
                        const g = r;
                        if (typeof b.title != "string")
                          return Z.errors = [
                            {
                              instancePath: t + "/meta/title",
                              schemaPath: "#/properties/meta/properties/title/type",
                              keyword: "type",
                              params: {
                                type: "string"
                              },
                              message: "must be string"
                            }
                          ], !1;
                        var f = g === r;
                      } else
                        var f = !0;
                      if (f) {
                        if (b.description !== void 0) {
                          const g = r;
                          if (typeof b.description != "string")
                            return Z.errors = [
                              {
                                instancePath: t + "/meta/description",
                                schemaPath: "#/properties/meta/properties/description/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          var f = g === r;
                        } else
                          var f = !0;
                        if (f) {
                          if (b.author !== void 0) {
                            const g = r;
                            if (typeof b.author != "string")
                              return Z.errors = [
                                {
                                  instancePath: t + "/meta/author",
                                  schemaPath: "#/properties/meta/properties/author/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                }
                              ], !1;
                            var f = g === r;
                          } else
                            var f = !0;
                          if (f)
                            if (b.categories !== void 0) {
                              let g = b.categories;
                              const w = r;
                              if (r === w)
                                if (Array.isArray(
                                  g
                                )) {
                                  var h = !0;
                                  const O = g.length;
                                  for (let B = 0; B < O; B++) {
                                    const F = r;
                                    if (typeof g[B] != "string")
                                      return Z.errors = [
                                        {
                                          instancePath: t + "/meta/categories/" + B,
                                          schemaPath: "#/properties/meta/properties/categories/items/type",
                                          keyword: "type",
                                          params: {
                                            type: "string"
                                          },
                                          message: "must be string"
                                        }
                                      ], !1;
                                    var h = F === r;
                                    if (!h)
                                      break;
                                  }
                                } else
                                  return Z.errors = [
                                    {
                                      instancePath: t + "/meta/categories",
                                      schemaPath: "#/properties/meta/properties/categories/type",
                                      keyword: "type",
                                      params: {
                                        type: "array"
                                      },
                                      message: "must be array"
                                    }
                                  ], !1;
                              var f = w === r;
                            } else
                              var f = !0;
                        }
                      }
                    }
                  }
                } else
                  return Z.errors = [
                    {
                      instancePath: t + "/meta",
                      schemaPath: "#/properties/meta/type",
                      keyword: "type",
                      params: { type: "object" },
                      message: "must be object"
                    }
                  ], !1;
              var u = S === r;
            } else
              var u = !0;
            if (u) {
              if (e.preferredVersions !== void 0) {
                let b = e.preferredVersions;
                const S = r;
                if (r === S)
                  if (b && typeof b == "object" && !Array.isArray(b)) {
                    let T;
                    if (b.php === void 0 && (T = "php") || b.wp === void 0 && (T = "wp"))
                      return Z.errors = [
                        {
                          instancePath: t + "/preferredVersions",
                          schemaPath: "#/properties/preferredVersions/required",
                          keyword: "required",
                          params: {
                            missingProperty: T
                          },
                          message: "must have required property '" + T + "'"
                        }
                      ], !1;
                    {
                      const v = r;
                      for (const g in b)
                        if (!(g === "php" || g === "wp"))
                          return Z.errors = [
                            {
                              instancePath: t + "/preferredVersions",
                              schemaPath: "#/properties/preferredVersions/additionalProperties",
                              keyword: "additionalProperties",
                              params: {
                                additionalProperty: g
                              },
                              message: "must NOT have additional properties"
                            }
                          ], !1;
                      if (v === r) {
                        if (b.php !== void 0) {
                          let g = b.php;
                          const w = r, M = r;
                          let O = !1;
                          const B = r;
                          Ge(g, {
                            instancePath: t + "/preferredVersions/php",
                            parentData: b,
                            parentDataProperty: "php",
                            rootData: l
                          }) || (s = s === null ? Ge.errors : s.concat(
                            Ge.errors
                          ), r = s.length);
                          var _ = B === r;
                          if (O = O || _, !O) {
                            const F = r;
                            if (typeof g != "string") {
                              const C = {
                                instancePath: t + "/preferredVersions/php",
                                schemaPath: "#/properties/preferredVersions/properties/php/anyOf/1/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              };
                              s === null ? s = [
                                C
                              ] : s.push(
                                C
                              ), r++;
                            }
                            if (g !== "latest") {
                              const C = {
                                instancePath: t + "/preferredVersions/php",
                                schemaPath: "#/properties/preferredVersions/properties/php/anyOf/1/const",
                                keyword: "const",
                                params: {
                                  allowedValue: "latest"
                                },
                                message: "must be equal to constant"
                              };
                              s === null ? s = [
                                C
                              ] : s.push(
                                C
                              ), r++;
                            }
                            var _ = F === r;
                            O = O || _;
                          }
                          if (O)
                            r = M, s !== null && (M ? s.length = M : s = null);
                          else {
                            const F = {
                              instancePath: t + "/preferredVersions/php",
                              schemaPath: "#/properties/preferredVersions/properties/php/anyOf",
                              keyword: "anyOf",
                              params: {},
                              message: "must match a schema in anyOf"
                            };
                            return s === null ? s = [F] : s.push(F), r++, Z.errors = s, !1;
                          }
                          var y = w === r;
                        } else
                          var y = !0;
                        if (y)
                          if (b.wp !== void 0) {
                            let g = b.wp;
                            const w = r, M = r;
                            let O = !1;
                            const B = r;
                            if (typeof g != "string") {
                              const x = {
                                instancePath: t + "/preferredVersions/wp",
                                schemaPath: "#/properties/preferredVersions/properties/wp/anyOf/0/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              };
                              s === null ? s = [
                                x
                              ] : s.push(
                                x
                              ), r++;
                            }
                            var P = B === r;
                            if (O = O || P, !O) {
                              const x = r;
                              if (typeof g != "string") {
                                const I = {
                                  instancePath: t + "/preferredVersions/wp",
                                  schemaPath: "#/properties/preferredVersions/properties/wp/anyOf/1/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                };
                                s === null ? s = [
                                  I
                                ] : s.push(
                                  I
                                ), r++;
                              }
                              if (g !== "latest") {
                                const I = {
                                  instancePath: t + "/preferredVersions/wp",
                                  schemaPath: "#/properties/preferredVersions/properties/wp/anyOf/1/const",
                                  keyword: "const",
                                  params: {
                                    allowedValue: "latest"
                                  },
                                  message: "must be equal to constant"
                                };
                                s === null ? s = [
                                  I
                                ] : s.push(
                                  I
                                ), r++;
                              }
                              var P = x === r;
                              if (O = O || P, !O) {
                                const I = r;
                                if (typeof g != "boolean") {
                                  const L = {
                                    instancePath: t + "/preferredVersions/wp",
                                    schemaPath: "#/properties/preferredVersions/properties/wp/anyOf/2/type",
                                    keyword: "type",
                                    params: {
                                      type: "boolean"
                                    },
                                    message: "must be boolean"
                                  };
                                  s === null ? s = [
                                    L
                                  ] : s.push(
                                    L
                                  ), r++;
                                }
                                if (g !== !1) {
                                  const L = {
                                    instancePath: t + "/preferredVersions/wp",
                                    schemaPath: "#/properties/preferredVersions/properties/wp/anyOf/2/const",
                                    keyword: "const",
                                    params: {
                                      allowedValue: !1
                                    },
                                    message: "must be equal to constant"
                                  };
                                  s === null ? s = [
                                    L
                                  ] : s.push(
                                    L
                                  ), r++;
                                }
                                var P = I === r;
                                O = O || P;
                              }
                            }
                            if (O)
                              r = M, s !== null && (M ? s.length = M : s = null);
                            else {
                              const x = {
                                instancePath: t + "/preferredVersions/wp",
                                schemaPath: "#/properties/preferredVersions/properties/wp/anyOf",
                                keyword: "anyOf",
                                params: {},
                                message: "must match a schema in anyOf"
                              };
                              return s === null ? s = [
                                x
                              ] : s.push(
                                x
                              ), r++, Z.errors = s, !1;
                            }
                            var y = w === r;
                          } else
                            var y = !0;
                      }
                    }
                  } else
                    return Z.errors = [
                      {
                        instancePath: t + "/preferredVersions",
                        schemaPath: "#/properties/preferredVersions/type",
                        keyword: "type",
                        params: { type: "object" },
                        message: "must be object"
                      }
                    ], !1;
                var u = S === r;
              } else
                var u = !0;
              if (u) {
                if (e.features !== void 0) {
                  let b = e.features;
                  const S = r;
                  if (r === S)
                    if (b && typeof b == "object" && !Array.isArray(b)) {
                      const T = r;
                      for (const v in b)
                        if (!(v === "intl" || v === "networking"))
                          return Z.errors = [
                            {
                              instancePath: t + "/features",
                              schemaPath: "#/properties/features/additionalProperties",
                              keyword: "additionalProperties",
                              params: {
                                additionalProperty: v
                              },
                              message: "must NOT have additional properties"
                            }
                          ], !1;
                      if (T === r) {
                        if (b.intl !== void 0) {
                          const v = r;
                          if (typeof b.intl != "boolean")
                            return Z.errors = [
                              {
                                instancePath: t + "/features/intl",
                                schemaPath: "#/properties/features/properties/intl/type",
                                keyword: "type",
                                params: {
                                  type: "boolean"
                                },
                                message: "must be boolean"
                              }
                            ], !1;
                          var k = v === r;
                        } else
                          var k = !0;
                        if (k)
                          if (b.networking !== void 0) {
                            const v = r;
                            if (typeof b.networking != "boolean")
                              return Z.errors = [
                                {
                                  instancePath: t + "/features/networking",
                                  schemaPath: "#/properties/features/properties/networking/type",
                                  keyword: "type",
                                  params: {
                                    type: "boolean"
                                  },
                                  message: "must be boolean"
                                }
                              ], !1;
                            var k = v === r;
                          } else
                            var k = !0;
                      }
                    } else
                      return Z.errors = [
                        {
                          instancePath: t + "/features",
                          schemaPath: "#/properties/features/type",
                          keyword: "type",
                          params: { type: "object" },
                          message: "must be object"
                        }
                      ], !1;
                  var u = S === r;
                } else
                  var u = !0;
                if (u) {
                  if (e.extraLibraries !== void 0) {
                    let b = e.extraLibraries;
                    const S = r;
                    if (r === S)
                      if (Array.isArray(b)) {
                        var q = !0;
                        const T = b.length;
                        for (let v = 0; v < T; v++) {
                          let g = b[v];
                          const w = r;
                          if (typeof g != "string")
                            return Z.errors = [
                              {
                                instancePath: t + "/extraLibraries/" + v,
                                schemaPath: "#/definitions/ExtraLibrary/type",
                                keyword: "type",
                                params: {
                                  type: "string"
                                },
                                message: "must be string"
                              }
                            ], !1;
                          if (g !== "wp-cli")
                            return Z.errors = [
                              {
                                instancePath: t + "/extraLibraries/" + v,
                                schemaPath: "#/definitions/ExtraLibrary/const",
                                keyword: "const",
                                params: {
                                  allowedValue: "wp-cli"
                                },
                                message: "must be equal to constant"
                              }
                            ], !1;
                          var q = w === r;
                          if (!q)
                            break;
                        }
                      } else
                        return Z.errors = [
                          {
                            instancePath: t + "/extraLibraries",
                            schemaPath: "#/properties/extraLibraries/type",
                            keyword: "type",
                            params: {
                              type: "array"
                            },
                            message: "must be array"
                          }
                        ], !1;
                    var u = S === r;
                  } else
                    var u = !0;
                  if (u) {
                    if (e.constants !== void 0) {
                      let b = e.constants;
                      const S = r;
                      if (r === r)
                        if (b && typeof b == "object" && !Array.isArray(b))
                          for (const v in b) {
                            let g = b[v];
                            const w = r;
                            if (typeof g != "string" && typeof g != "boolean" && !(typeof g == "number" && isFinite(g)))
                              return Z.errors = [
                                {
                                  instancePath: t + "/constants/" + v.replace(
                                    /~/g,
                                    "~0"
                                  ).replace(
                                    /\//g,
                                    "~1"
                                  ),
                                  schemaPath: "#/definitions/PHPConstants/additionalProperties/type",
                                  keyword: "type",
                                  params: {
                                    type: Ii.additionalProperties.type
                                  },
                                  message: "must be string,boolean,number"
                                }
                              ], !1;
                            var m = w === r;
                            if (!m)
                              break;
                          }
                        else
                          return Z.errors = [
                            {
                              instancePath: t + "/constants",
                              schemaPath: "#/definitions/PHPConstants/type",
                              keyword: "type",
                              params: {
                                type: "object"
                              },
                              message: "must be object"
                            }
                          ], !1;
                      var u = S === r;
                    } else
                      var u = !0;
                    if (u) {
                      if (e.plugins !== void 0) {
                        let b = e.plugins;
                        const S = r;
                        if (r === S)
                          if (Array.isArray(b)) {
                            var j = !0;
                            const T = b.length;
                            for (let v = 0; v < T; v++) {
                              let g = b[v];
                              const w = r, M = r;
                              let O = !1;
                              const B = r;
                              if (typeof g != "string") {
                                const x = {
                                  instancePath: t + "/plugins/" + v,
                                  schemaPath: "#/properties/plugins/items/anyOf/0/type",
                                  keyword: "type",
                                  params: {
                                    type: "string"
                                  },
                                  message: "must be string"
                                };
                                s === null ? s = [
                                  x
                                ] : s.push(
                                  x
                                ), r++;
                              }
                              var W = B === r;
                              if (O = O || W, !O) {
                                const x = r;
                                re(
                                  g,
                                  {
                                    instancePath: t + "/plugins/" + v,
                                    parentData: b,
                                    parentDataProperty: v,
                                    rootData: l
                                  }
                                ) || (s = s === null ? re.errors : s.concat(
                                  re.errors
                                ), r = s.length);
                                var W = x === r;
                                O = O || W;
                              }
                              if (O)
                                r = M, s !== null && (M ? s.length = M : s = null);
                              else {
                                const x = {
                                  instancePath: t + "/plugins/" + v,
                                  schemaPath: "#/properties/plugins/items/anyOf",
                                  keyword: "anyOf",
                                  params: {},
                                  message: "must match a schema in anyOf"
                                };
                                return s === null ? s = [
                                  x
                                ] : s.push(
                                  x
                                ), r++, Z.errors = s, !1;
                              }
                              var j = w === r;
                              if (!j)
                                break;
                            }
                          } else
                            return Z.errors = [
                              {
                                instancePath: t + "/plugins",
                                schemaPath: "#/properties/plugins/type",
                                keyword: "type",
                                params: {
                                  type: "array"
                                },
                                message: "must be array"
                              }
                            ], !1;
                        var u = S === r;
                      } else
                        var u = !0;
                      if (u) {
                        if (e.siteOptions !== void 0) {
                          let b = e.siteOptions;
                          const S = r;
                          if (r === S)
                            if (b && typeof b == "object" && !Array.isArray(
                              b
                            )) {
                              const T = r;
                              for (const v in b)
                                if (v !== "blogname") {
                                  const g = r;
                                  if (typeof b[v] != "string")
                                    return Z.errors = [
                                      {
                                        instancePath: t + "/siteOptions/" + v.replace(
                                          /~/g,
                                          "~0"
                                        ).replace(
                                          /\//g,
                                          "~1"
                                        ),
                                        schemaPath: "#/properties/siteOptions/additionalProperties/type",
                                        keyword: "type",
                                        params: {
                                          type: "string"
                                        },
                                        message: "must be string"
                                      }
                                    ], !1;
                                  var X = g === r;
                                  if (!X)
                                    break;
                                }
                              if (T === r && b.blogname !== void 0 && typeof b.blogname != "string")
                                return Z.errors = [
                                  {
                                    instancePath: t + "/siteOptions/blogname",
                                    schemaPath: "#/properties/siteOptions/properties/blogname/type",
                                    keyword: "type",
                                    params: {
                                      type: "string"
                                    },
                                    message: "must be string"
                                  }
                                ], !1;
                            } else
                              return Z.errors = [
                                {
                                  instancePath: t + "/siteOptions",
                                  schemaPath: "#/properties/siteOptions/type",
                                  keyword: "type",
                                  params: {
                                    type: "object"
                                  },
                                  message: "must be object"
                                }
                              ], !1;
                          var u = S === r;
                        } else
                          var u = !0;
                        if (u) {
                          if (e.login !== void 0) {
                            let b = e.login;
                            const S = r, $ = r;
                            let T = !1;
                            const v = r;
                            if (typeof b != "boolean") {
                              const w = {
                                instancePath: t + "/login",
                                schemaPath: "#/properties/login/anyOf/0/type",
                                keyword: "type",
                                params: {
                                  type: "boolean"
                                },
                                message: "must be boolean"
                              };
                              s === null ? s = [
                                w
                              ] : s.push(
                                w
                              ), r++;
                            }
                            var E = v === r;
                            if (T = T || E, !T) {
                              const w = r;
                              if (r === w)
                                if (b && typeof b == "object" && !Array.isArray(
                                  b
                                )) {
                                  let O;
                                  if (b.username === void 0 && (O = "username") || b.password === void 0 && (O = "password")) {
                                    const B = {
                                      instancePath: t + "/login",
                                      schemaPath: "#/properties/login/anyOf/1/required",
                                      keyword: "required",
                                      params: {
                                        missingProperty: O
                                      },
                                      message: "must have required property '" + O + "'"
                                    };
                                    s === null ? s = [
                                      B
                                    ] : s.push(
                                      B
                                    ), r++;
                                  } else {
                                    const B = r;
                                    for (const F in b)
                                      if (!(F === "username" || F === "password")) {
                                        const x = {
                                          instancePath: t + "/login",
                                          schemaPath: "#/properties/login/anyOf/1/additionalProperties",
                                          keyword: "additionalProperties",
                                          params: {
                                            additionalProperty: F
                                          },
                                          message: "must NOT have additional properties"
                                        };
                                        s === null ? s = [
                                          x
                                        ] : s.push(
                                          x
                                        ), r++;
                                        break;
                                      }
                                    if (B === r) {
                                      if (b.username !== void 0) {
                                        const F = r;
                                        if (typeof b.username != "string") {
                                          const x = {
                                            instancePath: t + "/login/username",
                                            schemaPath: "#/properties/login/anyOf/1/properties/username/type",
                                            keyword: "type",
                                            params: {
                                              type: "string"
                                            },
                                            message: "must be string"
                                          };
                                          s === null ? s = [
                                            x
                                          ] : s.push(
                                            x
                                          ), r++;
                                        }
                                        var N = F === r;
                                      } else
                                        var N = !0;
                                      if (N)
                                        if (b.password !== void 0) {
                                          const F = r;
                                          if (typeof b.password != "string") {
                                            const C = {
                                              instancePath: t + "/login/password",
                                              schemaPath: "#/properties/login/anyOf/1/properties/password/type",
                                              keyword: "type",
                                              params: {
                                                type: "string"
                                              },
                                              message: "must be string"
                                            };
                                            s === null ? s = [
                                              C
                                            ] : s.push(
                                              C
                                            ), r++;
                                          }
                                          var N = F === r;
                                        } else
                                          var N = !0;
                                    }
                                  }
                                } else {
                                  const O = {
                                    instancePath: t + "/login",
                                    schemaPath: "#/properties/login/anyOf/1/type",
                                    keyword: "type",
                                    params: {
                                      type: "object"
                                    },
                                    message: "must be object"
                                  };
                                  s === null ? s = [
                                    O
                                  ] : s.push(
                                    O
                                  ), r++;
                                }
                              var E = w === r;
                              T = T || E;
                            }
                            if (T)
                              r = $, s !== null && ($ ? s.length = $ : s = null);
                            else {
                              const w = {
                                instancePath: t + "/login",
                                schemaPath: "#/properties/login/anyOf",
                                keyword: "anyOf",
                                params: {},
                                message: "must match a schema in anyOf"
                              };
                              return s === null ? s = [
                                w
                              ] : s.push(
                                w
                              ), r++, Z.errors = s, !1;
                            }
                            var u = S === r;
                          } else
                            var u = !0;
                          if (u) {
                            if (e.steps !== void 0) {
                              let b = e.steps;
                              const S = r;
                              if (r === S)
                                if (Array.isArray(
                                  b
                                )) {
                                  var J = !0;
                                  const T = b.length;
                                  for (let v = 0; v < T; v++) {
                                    let g = b[v];
                                    const w = r, M = r;
                                    let O = !1;
                                    const B = r;
                                    a(
                                      g,
                                      {
                                        instancePath: t + "/steps/" + v,
                                        parentData: b,
                                        parentDataProperty: v,
                                        rootData: l
                                      }
                                    ) || (s = s === null ? a.errors : s.concat(
                                      a.errors
                                    ), r = s.length);
                                    var K = B === r;
                                    if (O = O || K, !O) {
                                      const x = r;
                                      if (typeof g != "string") {
                                        const I = {
                                          instancePath: t + "/steps/" + v,
                                          schemaPath: "#/properties/steps/items/anyOf/1/type",
                                          keyword: "type",
                                          params: {
                                            type: "string"
                                          },
                                          message: "must be string"
                                        };
                                        s === null ? s = [
                                          I
                                        ] : s.push(
                                          I
                                        ), r++;
                                      }
                                      var K = x === r;
                                      if (O = O || K, !O) {
                                        const I = r, ie = {
                                          instancePath: t + "/steps/" + v,
                                          schemaPath: "#/properties/steps/items/anyOf/2/not",
                                          keyword: "not",
                                          params: {},
                                          message: "must NOT be valid"
                                        };
                                        s === null ? s = [
                                          ie
                                        ] : s.push(
                                          ie
                                        ), r++;
                                        var K = I === r;
                                        if (O = O || K, !O) {
                                          const H = r;
                                          if (typeof g != "boolean") {
                                            const V = {
                                              instancePath: t + "/steps/" + v,
                                              schemaPath: "#/properties/steps/items/anyOf/3/type",
                                              keyword: "type",
                                              params: {
                                                type: "boolean"
                                              },
                                              message: "must be boolean"
                                            };
                                            s === null ? s = [
                                              V
                                            ] : s.push(
                                              V
                                            ), r++;
                                          }
                                          if (g !== !1) {
                                            const V = {
                                              instancePath: t + "/steps/" + v,
                                              schemaPath: "#/properties/steps/items/anyOf/3/const",
                                              keyword: "const",
                                              params: {
                                                allowedValue: !1
                                              },
                                              message: "must be equal to constant"
                                            };
                                            s === null ? s = [
                                              V
                                            ] : s.push(
                                              V
                                            ), r++;
                                          }
                                          var K = H === r;
                                          if (O = O || K, !O) {
                                            const V = r;
                                            if (g !== null) {
                                              const fe = {
                                                instancePath: t + "/steps/" + v,
                                                schemaPath: "#/properties/steps/items/anyOf/4/type",
                                                keyword: "type",
                                                params: {
                                                  type: "null"
                                                },
                                                message: "must be null"
                                              };
                                              s === null ? s = [
                                                fe
                                              ] : s.push(
                                                fe
                                              ), r++;
                                            }
                                            var K = V === r;
                                            O = O || K;
                                          }
                                        }
                                      }
                                    }
                                    if (O)
                                      r = M, s !== null && (M ? s.length = M : s = null);
                                    else {
                                      const x = {
                                        instancePath: t + "/steps/" + v,
                                        schemaPath: "#/properties/steps/items/anyOf",
                                        keyword: "anyOf",
                                        params: {},
                                        message: "must match a schema in anyOf"
                                      };
                                      return s === null ? s = [
                                        x
                                      ] : s.push(
                                        x
                                      ), r++, Z.errors = s, !1;
                                    }
                                    var J = w === r;
                                    if (!J)
                                      break;
                                  }
                                } else
                                  return Z.errors = [
                                    {
                                      instancePath: t + "/steps",
                                      schemaPath: "#/properties/steps/type",
                                      keyword: "type",
                                      params: {
                                        type: "array"
                                      },
                                      message: "must be array"
                                    }
                                  ], !1;
                              var u = S === r;
                            } else
                              var u = !0;
                            if (u)
                              if (e.$schema !== void 0) {
                                const b = r;
                                if (typeof e.$schema != "string")
                                  return Z.errors = [
                                    {
                                      instancePath: t + "/$schema",
                                      schemaPath: "#/properties/%24schema/type",
                                      keyword: "type",
                                      params: {
                                        type: "string"
                                      },
                                      message: "must be string"
                                    }
                                  ], !1;
                                var u = b === r;
                              } else
                                var u = !0;
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    } else
      return Z.errors = [
        {
          instancePath: t,
          schemaPath: "#/type",
          keyword: "type",
          params: { type: "object" },
          message: "must be object"
        }
      ], !1;
  return Z.errors = s, r === 0;
}
function vr(e, { instancePath: t = "", parentData: o, parentDataProperty: n, rootData: l = e } = {}) {
  let s = null, r = 0;
  return Z(e, {
    instancePath: t,
    parentData: o,
    parentDataProperty: n,
    rootData: l
  }) || (s = s === null ? Z.errors : s.concat(Z.errors), r = s.length), vr.errors = s, r === 0;
}
function Wt(e) {
  const t = e.trim().replace(/\/+$/, "");
  return /^https:\/\/.+\.git$/.test(t) || /^https:\/\/github\.com\/[^/]+\/[^/]+$/.test(t) ? !0 : /^https:\/\/gitlab\.com\/[^/]+\/[^/]+(\/[^/]+)*$/.test(
    t
  );
}
class Dt extends Error {
  constructor(t, o) {
    super(t), this.name = "InvalidBlueprintError", this.validationErrors = o;
  }
}
const { wpCLI: Hi, ...gt } = Fi, Yi = {
  ...gt,
  "wp-cli": Hi,
  importFile: gt.importWxr
};
class Ji extends Error {
  constructor(t) {
    const { stepNumber: o, step: n, cause: l } = t, s = l instanceof Error ? l : new Error(String(l)), r = `Error when executing the blueprint step #${o}`, u = s.message ? `${r}: ${s.message}` : r;
    super(u, { cause: s }), this.name = "BlueprintStepExecutionError", this.stepNumber = o, this.step = n, this.messages = (s.message || "").split(`
`).map((f) => f.trim()).filter(Boolean);
  }
}
async function st(e, t = {}) {
  const o = {
    ...t
  };
  let n;
  return Rr(e) ? (n = await Zi(e), o.streamBundledFile = function(...l) {
    return e.read(...l);
  }) : n = e, Gi(n, o);
}
function Rr(e) {
  return e && "read" in e && typeof e.read == "function";
}
async function Zi(e) {
  if (!Rr(e))
    return e;
  const o = await (await e.read("blueprint.json")).text();
  return JSON.parse(o);
}
function Gi(e, {
  progress: t = new ns(),
  semaphore: o = new kt({ concurrency: 3 }),
  onStepCompleted: n = () => {
  },
  onBlueprintValidated: l = () => {
  },
  corsProxy: s,
  streamBundledFile: r,
  gitAdditionalHeadersCallback: u,
  additionalSteps: f
} = {}) {
  var m, j, W, X, E, N, J, K, Q, b, S;
  e = structuredClone(e), e = {
    ...e,
    steps: (e.steps || []).filter(Ki).filter(eo)
  }, e.steps = [...e.steps || [], ...f || []], ((m = e.preferredVersions) == null ? void 0 : m.wp) === !1 && io(e);
  for (const $ of e.steps)
    !$ || typeof $ != "object" || ($.step === "importFile" ? ($.step = "importWxr", ae.warn(
      'The "importFile" step is deprecated. Use "importWxr" instead.'
    )) : ($ == null ? void 0 : $.step) === "installPlugin" && "pluginZipFile" in $ ? ($.pluginData = $.pluginZipFile, ae.warn(
      'The "pluginZipFile" option of the "installPlugin" step is deprecated. Use "pluginData" instead.'
    )) : ($ == null ? void 0 : $.step) === "installTheme" && "themeZipFile" in $ && ($.themeData = $.themeZipFile, ae.warn(
      'The "themeZipFile" option of the "installTheme" step is deprecated. Use "themeData" instead.'
    )));
  if (e.constants && e.steps.unshift({
    step: "defineWpConfigConsts",
    consts: e.constants
  }), e.siteOptions && e.steps.unshift({
    step: "setSiteOptions",
    options: e.siteOptions
  }), e.plugins) {
    const $ = e.plugins.map((T) => typeof T == "string" ? Wt(T) ? {
      resource: "zip",
      inner: {
        resource: "git:directory",
        url: T.trim().replace(/\/+$/, ""),
        ref: "HEAD"
      }
    } : T.startsWith("https://") ? {
      resource: "url",
      url: T
    } : {
      resource: "wordpress.org/plugins",
      slug: T
    } : T).map((T) => ({
      step: "installPlugin",
      pluginData: T
    }));
    e.steps.unshift(...$);
  }
  e.login && e.steps.unshift({
    step: "login",
    ...e.login === !0 ? { username: "admin" } : e.login
  });
  const h = ((j = e.steps) == null ? void 0 : j.findIndex(
    ($) => typeof $ == "object" && ($ == null ? void 0 : $.step) && ["wp-cli", "enableMultisite"].includes($.step)
  )) ?? -1;
  if ((W = e == null ? void 0 : e.extraLibraries) != null && W.includes("wp-cli") || h !== -1) {
    const $ = {
      step: "writeFile",
      data: Lt,
      path: Tr
    };
    h === -1 ? (X = e.steps) == null || X.push($) : (E = e.steps) == null || E.splice(
      h,
      0,
      $
    );
  }
  const _ = (N = e.steps) == null ? void 0 : N.findIndex(
    ($) => typeof $ == "object" && ($ == null ? void 0 : $.step) === "importWxr"
  );
  _ !== void 0 && _ > -1 && ((J = e.steps) == null || J.splice(_, 0, {
    step: "installPlugin",
    pluginData: {
      resource: "wordpress.org/plugins",
      slug: "wordpress-importer"
    }
  }));
  const y = Bt(e);
  if (!y.valid) {
    const { errors: $ } = y, T = Qi(e, $);
    throw new Dt(
      `Invalid Blueprint: The Blueprint does not conform to the schema.

Found ${$.length} validation error(s):

${T}

Please review your Blueprint and fix these issues. Learn more about the Blueprint format: https://wordpress.github.io/wordpress-playground/blueprints/data-format`,
      $
    );
  }
  l(e);
  const P = e.steps || [], k = P.reduce(
    ($, T) => {
      var v;
      return $ + (((v = T.progress) == null ? void 0 : v.weight) || 1);
    },
    0
  ), q = P.map(
    ($) => ro($, {
      semaphore: o,
      rootProgressTracker: t,
      totalProgressWeight: k,
      corsProxy: s,
      streamBundledFile: r,
      gitAdditionalHeadersCallback: u
    })
  );
  return {
    versions: {
      php: Xi(
        (K = e.preferredVersions) == null ? void 0 : K.php,
        Xe,
        Gr
      ),
      wp: ((Q = e.preferredVersions) == null ? void 0 : Q.wp) || "latest"
    },
    features: {
      // Disable intl by default to reduce the transfer size
      intl: ((b = e.features) == null ? void 0 : b.intl) ?? !1,
      // Enable network access by default
      networking: ((S = e.features) == null ? void 0 : S.networking) ?? !0
    },
    extraLibraries: e.extraLibraries || [],
    run: async ($) => {
      try {
        for (const { resources: T } of q)
          for (const v of T)
            v.setPlayground($), v.isAsync && v.resolve().catch(() => {
            });
        for (const [T, { run: v, step: g }] of Object.entries(q))
          try {
            const w = await v($);
            n(w, g);
          } catch (w) {
            const M = Number(T) + 1;
            throw new Ji({
              stepNumber: M,
              step: g,
              cause: w
            });
          }
      } finally {
        try {
          const T = await $.pathToInternalUrl(e.landingPage || "/");
          await $.goTo(
            "/index.php?playground-redirection-handler&next=" + encodeURIComponent(T)
          );
        } catch {
        }
        t.finish();
      }
    }
  };
}
function Qi(e, t) {
  return t.map((o, n) => {
    var u;
    const l = o.instancePath || "/";
    let s = o.message || "validation failed", r = "";
    if (s.includes("must NOT have additional properties")) {
      const f = (u = o.params) == null ? void 0 : u.additionalProperty;
      if (f) {
        s = `has unexpected property "${f}"`;
        try {
          const h = l.split("/").filter(Boolean);
          let _ = e;
          for (const y of h)
            _ && typeof _ == "object" && (_ = _[y]);
          if (_ && typeof _ == "object") {
            const y = _[f], P = JSON.stringify(y);
            r = `
  "${f}": ${P}
  ${"^".repeat(
              f.length + 2
            )} This property is not recognized`;
          }
        } catch {
        }
      }
    } else
      try {
        const f = l.split("/").filter(Boolean);
        let h = e;
        for (const _ of f)
          h && typeof h == "object" && (h = h[_]);
        if (h !== void 0) {
          const _ = JSON.stringify(h, null, 2);
          r = `
  Value: ${_.length > 200 ? _.substring(0, 200) + "..." : _}`;
        }
      } catch {
      }
    return `${n + 1}. At path "${l}": ${s}${r}`;
  }).join(`

`);
}
function Bt(e) {
  var l;
  const t = vr(e);
  if (t)
    return { valid: t };
  const o = /* @__PURE__ */ new Set();
  for (const s of vr.errors)
    s.schemaPath.startsWith("#/properties/steps/items/anyOf") || o.add(s.instancePath);
  return {
    valid: !1,
    errors: ((l = vr.errors) == null ? void 0 : l.filter(
      (s) => !(s.schemaPath.startsWith(
        "#/properties/steps/items/anyOf"
      ) && o.has(s.instancePath))
    )) ?? []
  };
}
function Xi(e, t, o) {
  return (e === "7.2" || e === "7.3") && (ae.warn(
    `PHP ${e} is no longer supported. Automatically upgrading to PHP 7.4.`
  ), e = "7.4"), e && t.includes(e) ? e : o;
}
function Ki(e) {
  return !!(typeof e == "object" && e);
}
function eo(e) {
  return ["setPhpIniEntry", "request"].includes(e.step) ? (ae.warn(
    `The "${e.step}" Blueprint is no longer supported and you can remove it from your Blueprint.`
  ), !1) : !0;
}
function ro(e, {
  semaphore: t,
  rootProgressTracker: o,
  totalProgressWeight: n,
  corsProxy: l,
  streamBundledFile: s,
  gitAdditionalHeadersCallback: r
}) {
  var k, q;
  const u = o.stage(
    (((k = e.progress) == null ? void 0 : k.weight) || 1) / n,
    (q = e.progress) == null ? void 0 : q.caption
  ), f = {};
  for (const m of Object.keys(e)) {
    let j = e[m];
    qs(j) && (j = ge.create(j, {
      semaphore: t,
      corsProxy: l,
      streamBundledFile: s,
      gitAdditionalHeadersCallback: r
    })), f[m] = j;
  }
  const h = async (m) => {
    var j, W;
    try {
      return (j = e.progress) != null && j.caption && u.setCaption(e.progress.caption), u.fillSlowly(), await Yi[e.step](
        m,
        await to(f),
        {
          tracker: u,
          initialCaption: (W = e.progress) == null ? void 0 : W.caption
        }
      );
    } finally {
      u.finish();
    }
  }, _ = _t(f), y = _t(f).filter(
    (m) => m.isAsync
  ), P = 1 / (y.length + 1);
  for (const m of y)
    m.progress = u.stage(P);
  return { run: h, step: e, resources: _ };
}
function _t(e) {
  const t = [];
  for (const o in e) {
    const n = e[o];
    n instanceof ge && t.push(n);
  }
  return t;
}
async function to(e) {
  const t = {};
  for (const o in e) {
    const n = e[o];
    n instanceof ge ? t[o] = await n.resolve() : t[o] = n;
  }
  return t;
}
async function An(e, t) {
  await e.run(t);
}
const so = /* @__PURE__ */ new Set([
  "installPlugin",
  "installTheme",
  "activatePlugin",
  "activateTheme",
  "login",
  "setSiteOptions",
  "updateUserMeta",
  "importWxr",
  "importFile",
  "importWordPressFiles",
  "enableMultisite",
  "wp-cli",
  "resetData"
]);
function io(e) {
  var n, l;
  const t = [];
  (n = e.plugins) != null && n.length && t.push("plugins"), e.siteOptions && t.push("siteOptions"), e.login && t.push("login"), (l = e.extraLibraries) != null && l.includes("wp-cli") && t.push("extraLibraries includes 'wp-cli'");
  const o = (e.steps || []).filter(
    (s) => !!s && typeof s == "object" && "step" in s
  ).map((s) => s.step).filter((s) => so.has(s));
  if (o.length && t.push(`steps: ${[...new Set(o)].join(", ")}`), t.length)
    throw new Dt(
      `Blueprint has \`preferredVersions.wp: false\` but uses WordPress-only features: ${t.join("; ")}. Remove these or drop \`preferredVersions.wp: false\`.`,
      []
    );
}
async function jn(e) {
  if (oo(e)) {
    const { validateBlueprintV2Declaration: t } = await import("./validate-blueprint-v2-BetmdPf6.js");
    return t(e);
  }
  return Bt(e);
}
function oo(e) {
  return typeof e == "object" && e !== null && "version" in e && e.version === 2;
}
const no = [
  "latest",
  "beta",
  "trunk",
  "nightly",
  "none"
], Mt = "custom", ao = /^\d+\.\d+(?:\.\d+)?(?:-(?:beta|rc)\d+)?$/i, po = Xe.filter(
  (e) => e !== "next"
);
async function Vt(e, t = "create-new-site", o) {
  var r, u;
  if (!lo(e))
    throw new Error("Expected a Blueprint v2 declaration.");
  const { assertValidBlueprintV2Declaration: n } = await import("./validate-blueprint-v2-BetmdPf6.js");
  n(e), o == null || o(e);
  const l = (r = e.applicationOptions) == null ? void 0 : r["wordpress-playground"], s = await mo(
    e,
    t === "create-new-site"
  );
  return {
    phpVersion: uo(e),
    wpVersion: s,
    intl: ((u = l == null ? void 0 : l.loadPhpExtensions) == null ? void 0 : u.includes("intl")) ?? !1,
    networking: (l == null ? void 0 : l.networkAccess) ?? !1,
    constants: e.constants ?? {},
    extraLibraries: []
  };
}
async function qn(e, t) {
  const o = e.wordpressVersion;
  zt(o) && (it(o), !Ke(
    t,
    o
  ) && vo(
    t,
    o
  ));
}
function lo(e) {
  return e.version === 2;
}
function uo(e) {
  const t = e.phpVersion;
  if (typeof t == "string")
    return wt(t);
  const o = fo(t);
  if (o) {
    const l = wt(o);
    if (t && typeof t == "object" && Hr(
      l,
      t
    ))
      return l;
    throw new Error(
      `Blueprint v2 recommended PHP version "${o}" does not satisfy constraints ${JSON.stringify(t)}.`
    );
  }
  const n = co(t);
  if (n)
    return n;
  if (t && typeof t == "object")
    throw new Error(
      `Unsatisfiable Blueprint v2 PHP version constraints ${JSON.stringify(t)}. Supported versions: ${Xe.join(", ")}.`
    );
  return Br;
}
function wt(e) {
  if (e === "latest")
    return Gr;
  if (Xe.includes(e))
    return e;
  throw new Error(
    `Unsupported Blueprint v2 PHP version "${e}". Supported versions: ${Xe.join(", ")}.`
  );
}
function fo(e) {
  if (!(!e || typeof e != "object") && "recommended" in e)
    return typeof e.recommended == "string" ? e.recommended : void 0;
}
function co(e) {
  if (!(!e || typeof e != "object"))
    return Hr(Br, e) ? Br : po.find(
      (t) => Hr(t, e)
    );
}
function Hr(e, t) {
  if (e === "next")
    return !1;
  const o = bt(t == null ? void 0 : t.min);
  if (o && vt(e, o) < 0)
    return !1;
  const n = bt(t == null ? void 0 : t.max);
  return !(n && vt(e, n) > 0);
}
function bt(e) {
  return e === "latest" ? Gr : e;
}
function vt(e, t) {
  const o = Pt(e), n = Pt(t);
  for (let l = 0; l < 3; l++) {
    const s = o[l] - n[l];
    if (s !== 0)
      return s;
  }
  return 0;
}
function Pt(e) {
  const [t = 0, o = 0, n = 0] = e.split(".").map((l) => Number(l));
  return [t, o, n];
}
async function mo(e, t) {
  const o = e.wordpressVersion;
  if (typeof o == "string")
    return yo(o);
  if (zt(o)) {
    if (!t)
      return it(o), "latest";
    const n = await ho(o);
    if (n)
      return n;
    throw new Error(
      `Unsatisfiable Blueprint v2 WordPress version constraints ${JSON.stringify(o)}. No available WordPress release satisfies the declared bounds.`
    );
  }
  return o && typeof o == "object" ? Mt : "latest";
}
function yo(e) {
  if ($o(e))
    return e;
  if (Oo(e))
    return Mt;
  if (no.includes(e) || ao.test(e))
    return e;
  throw new Error(
    `Unsupported Blueprint v2 WordPress version "${e}". Use latest, beta, trunk, nightly, or a version like 6.8, 6.8.1, 6.8-beta1, 6.8-rc1; or use none to boot PHP without WordPress.`
  );
}
function zt(e) {
  return !e || typeof e != "object" ? !1 : "min" in e;
}
async function ho(e) {
  it(e);
  const t = e.preferred, o = await go(e);
  if (t && t !== "latest") {
    const n = o.filter(
      (s) => wo(s, t)
    );
    if (n.length === 0)
      throw new Error(
        `Blueprint v2 preferred WordPress version "${t}" is not available.`
      );
    const l = n.find(
      (s) => Ke(s, e)
    );
    if (l)
      return l;
    throw new Error(
      `Blueprint v2 preferred WordPress version "${t}" does not satisfy constraints ${JSON.stringify(e)}.`
    );
  }
  return o.find(
    (n) => Ke(n, e)
  );
}
function it(e) {
  Po(e), Dr(
    "wordpressVersion.min",
    e.min
  ), e.max && Dr(
    "wordpressVersion.max",
    e.max
  );
  const t = e.preferred;
  if (t && t !== "latest" && (Dr(
    "wordpressVersion.preferred",
    t
  ), !bo(
    t,
    e
  )))
    throw new Error(
      `Blueprint v2 preferred WordPress version "${t}" does not satisfy constraints ${JSON.stringify(e)}.`
    );
  if (!Ke(
    e.min,
    e
  ))
    throw new Error(
      `Unsatisfiable Blueprint v2 WordPress version constraints ${JSON.stringify(e)}. The minimum version exceeds the maximum version.`
    );
}
async function go(e) {
  const t = (await Ts()).map(
    _o
  );
  if (e && [e.min, e.max, e.preferred].some(
    (o) => {
      var n;
      return o && ((n = Oe(o)) == null ? void 0 : n.suffix) !== void 0;
    }
  )) {
    const o = await Rs("beta");
    t.push(o.version);
  }
  return Array.from(new Set(t)).filter(Ht).sort((o, n) => Or(n, o));
}
function _o(e) {
  return /^\d+\.\d+$/.test(e) ? `${e}.0` : e;
}
function wo(e, t) {
  const o = Oe(e), n = Oe(t);
  return !o || !n ? !1 : !n.patchSpecified && !n.suffix ? !o.suffix && o.parts[0] === n.parts[0] && o.parts[1] === n.parts[1] : Or(e, t) === 0;
}
function bo(e, t) {
  const o = Oe(e);
  if (!o)
    return !1;
  if (o.patchSpecified || o.suffix)
    return Ke(e, t);
  const n = Oe(t.min), l = o.parts.slice(0, 2), s = n.parts.slice(0, 2);
  if ($t(l, s) < 0)
    return !1;
  if (!t.max)
    return !0;
  const r = Oe(t.max), u = r.parts.slice(0, 2), f = $t(
    l,
    u
  );
  return f < 0 || f === 0 && !r.suffix;
}
function $t(e, t) {
  for (let o = 0; o < 2; o++) {
    const n = e[o] - t[o];
    if (n !== 0)
      return n;
  }
  return 0;
}
function vo(e, t) {
  throw new Error(
    `Installed WordPress version "${e}" does not satisfy Blueprint v2 wordpressVersion ${JSON.stringify(t)}.`
  );
}
function Po(e) {
  Wr(
    "wordpressVersion.min",
    e.min
  ), e.max !== void 0 && Wr(
    "wordpressVersion.max",
    e.max
  ), e.preferred !== void 0 && Wr(
    "wordpressVersion.preferred",
    e.preferred
  );
}
function Wr(e, t) {
  if (typeof t != "string")
    throw new Error(
      `Unsupported Blueprint v2 WordPress version constraint ${e} ${JSON.stringify(t)}. Use a version like 6.8, 6.8.1, 6.8-beta1, or 6.8-rc1.`
    );
}
function Dr(e, t) {
  if (!Ht(t))
    throw new Error(
      `Unsupported Blueprint v2 WordPress version constraint ${e} "${t}". Use a version like 6.8, 6.8.1, 6.8-beta1, or 6.8-rc1.`
    );
}
function Ke(e, t) {
  const o = Oe(e), n = Oe(t.min);
  if (!o || !n || Or(e, t.min) < 0)
    return !1;
  if (!t.max)
    return !0;
  const l = Oe(t.max);
  return l ? !l.patchSpecified && !l.suffix && o.parts[0] === l.parts[0] && o.parts[1] === l.parts[1] ? !0 : Or(e, t.max) <= 0 : !1;
}
function Or(e, t) {
  const o = Oe(e), n = Oe(t);
  if (!o || !n)
    throw new Error(
      `Cannot compare WordPress versions "${e}" and "${t}".`
    );
  for (let l = 0; l < o.parts.length; l++) {
    const s = o.parts[l] - n.parts[l];
    if (s !== 0)
      return s;
  }
  return 0;
}
function Ht(e) {
  return Oe(e) !== null;
}
function Oe(e) {
  const t = e.match(
    /^(\d+)\.(\d+)(?:\.(\d+))?(?:-(beta|rc)(\d+))?$/i
  );
  if (!t)
    return null;
  const [, o, n, l, s, r = "0"] = t, u = s == null ? void 0 : s.toLowerCase(), f = u ? u === "beta" ? 0 : 1 : 2;
  return {
    parts: [
      Number(o),
      Number(n),
      Number(l ?? "0"),
      f,
      Number(r)
    ],
    patchSpecified: l !== void 0,
    suffix: u
  };
}
function $o(e) {
  return e.startsWith("http://") || e.startsWith("https://");
}
function Oo(e) {
  return e.startsWith("/") || e.startsWith("./") || e.startsWith("../");
}
class $e extends Error {
  constructor(t, o = "This Blueprint v2 feature is not supported by the TypeScript runner yet.") {
    super(`${t}: ${o}`), this.name = "UnsupportedBlueprintV2FeatureError", this.featurePath = t;
  }
}
const ot = [
  "posts",
  "pages",
  "comments"
];
async function ko(e, t = {}) {
  const o = await Vt(
    e,
    t.siteMode,
    t.onBlueprintValidated
  ), n = Ao(e, t.siteMode), { steps: l, unsupportedPlan: s } = jo(n), r = Eo(
    e,
    o,
    l
  );
  return {
    runtime: o,
    applicationOptions: e.applicationOptions,
    plan: n,
    steps: l,
    unsupportedPlan: s,
    run: async (u) => {
      if (s.length > 0)
        throw new $e(
          "executionPlan",
          To(s)
        );
      await (await st(r, {
        progress: t.progress,
        streamBundledFile: t.streamBundledFile
      })).run(u);
    }
  };
}
async function Ln(e, t = {}) {
  const { assertValidBlueprintV2Declaration: o } = await import("./validate-blueprint-v2-BetmdPf6.js");
  o(e);
  const n = pn(
    e.wordpressVersion
  );
  if (!n)
    return;
  const l = at(n, "wordpress");
  return await ge.create(
    pt(l) ? {
      resource: "zip",
      inner: l,
      name: "wordpress.zip"
    } : l,
    t
  ).resolve();
}
function Eo(e, t, o) {
  var l;
  const n = (l = e.applicationOptions) == null ? void 0 : l["wordpress-playground"];
  return {
    preferredVersions: {
      php: t.phpVersion,
      wp: e.wordpressVersion === "none" ? !1 : t.wpVersion
    },
    features: {
      intl: t.intl,
      networking: t.networking
    },
    extraLibraries: t.extraLibraries,
    landingPage: n == null ? void 0 : n.landingPage,
    login: n == null ? void 0 : n.login,
    steps: o
  };
}
function To(e) {
  return `Blueprint v2 execution plan contains unsupported items: ${e.map(
    (o) => `${So(o)} (${Ro(o)})`
  ).join(", ")}.`;
}
function Ro(e) {
  return e.type === "runStep" ? e.step.step : e.type;
}
function So(e) {
  return "sourcePath" in e ? e.sourcePath : `/${e.type}`;
}
function Ao(e, t = "create-new-site") {
  var l, s;
  const o = [], n = e.contentBaseline;
  if (t === "create-new-site" && n !== void 0) {
    const r = Yt(n);
    ot.some(
      (u) => !r.includes(u)
    ) && o.push({
      type: "applyContentBaseline",
      contentBaseline: n,
      sourcePath: "/contentBaseline"
    });
  }
  t === "create-new-site" && e.usersBaseline === "empty" && o.push({
    type: "applyUsersBaseline",
    sourcePath: "/usersBaseline"
  }), e.constants && Object.keys(e.constants).length > 0 && o.push({
    type: "defineWpConfigConsts",
    consts: e.constants
  }), e.siteOptions && Object.keys(e.siteOptions).length > 0 && o.push({
    type: "setSiteOptions",
    options: e.siteOptions
  });
  for (const [r, u] of (e.muPlugins ?? []).entries())
    o.push({
      type: "installMuPlugin",
      muPlugin: u,
      sourcePath: `/muPlugins/${r}`
    });
  for (const [r, u] of (e.themes ?? []).entries())
    o.push({
      type: "installTheme",
      theme: u,
      active: !1,
      sourcePath: `/themes/${r}`
    });
  e.activeTheme !== void 0 && o.push({
    type: "installTheme",
    theme: e.activeTheme,
    active: !0,
    sourcePath: "/activeTheme"
  });
  for (const [r, u] of (e.plugins ?? []).entries())
    o.push({
      type: "installPlugin",
      plugin: u,
      sourcePath: `/plugins/${r}`
    });
  e.fonts && Object.keys(e.fonts).length > 0 && o.push({
    type: "installFonts",
    fonts: e.fonts
  });
  for (const [r, u] of (e.media ?? []).entries())
    o.push({
      type: "importMedia",
      media: u,
      sourcePath: `/media/${r}`
    });
  e.siteLanguage && o.push({
    type: "setSiteLanguage",
    language: e.siteLanguage
  }), (l = e.roles) != null && l.length && o.push({
    type: "defineRoles",
    roles: e.roles
  }), (s = e.users) != null && s.length && o.push({
    type: "defineUsers",
    users: e.users
  }), e.postTypes && Object.keys(e.postTypes).length > 0 && o.push({
    type: "definePostTypes",
    postTypes: e.postTypes
  });
  for (const [r, u] of (e.content ?? []).entries())
    o.push({
      type: "importContent",
      content: u,
      sourcePath: `/content/${r}`
    });
  for (const [r, u] of (e.additionalStepsAfterExecution ?? []).entries())
    o.push({
      type: "runStep",
      step: u,
      sourcePath: `/additionalStepsAfterExecution/${r}`
    });
  return o;
}
function jo(e) {
  const t = [], o = [], n = {
    nextTempFileIndex: 0
  };
  for (const l of e) {
    const s = Fo(
      l,
      n
    );
    s ? t.push(...qo(s, l)) : o.push(l);
  }
  return { steps: t, unsupportedPlan: o };
}
function qo(e, t) {
  if (e.length === 0)
    return e;
  const o = Lo(t), n = 1 / e.length;
  return e.map((l) => {
    var s, r;
    return {
      ...l,
      progress: {
        ...l.progress,
        caption: ((s = l.progress) == null ? void 0 : s.caption) ?? o,
        weight: ((r = l.progress) == null ? void 0 : r.weight) ?? n
      }
    };
  });
}
function Lo(e) {
  switch (e.type) {
    case "applyContentBaseline":
      return "Removing initial content";
    case "applyUsersBaseline":
      return "Removing initial users";
    case "defineWpConfigConsts":
      return "Defining constants";
    case "setSiteOptions":
      return "Setting site options";
    case "installMuPlugin":
      return "Installing must-use plugin";
    case "installTheme":
      return e.active ? "Installing active theme" : "Installing theme";
    case "installPlugin":
      return "Installing plugin";
    case "installFonts":
      return "Installing fonts";
    case "importMedia":
      return "Importing media";
    case "setSiteLanguage":
      return "Setting site language";
    case "defineRoles":
      return "Creating roles";
    case "defineUsers":
      return "Creating users";
    case "definePostTypes":
      return "Registering post types";
    case "importContent":
      return No(e.content);
    case "runStep":
      return xo(e.step);
  }
  return nt(e);
}
function nt(e) {
  throw new Error(`Unexpected Blueprint v2 progress item: ${e}`);
}
function No(e) {
  switch (e.type) {
    case "mysql-dump":
      return "Importing SQL content";
    case "posts":
      return "Importing posts";
    case "wxr":
      return "Importing WXR content";
  }
  return nt(e);
}
function xo(e) {
  switch (e.step) {
    case "activatePlugin":
      return "Activating plugin";
    case "activateTheme":
      return "Activating theme";
    case "cp":
      return "Copying files";
    case "defineConstants":
      return "Defining constants";
    case "enableMultisite":
      return "Enabling multisite";
    case "importContent":
      return "Importing content";
    case "importMedia":
      return "Importing media";
    case "importThemeStarterContent":
      return "Importing theme starter content";
    case "installPlugin":
      return "Installing plugin";
    case "installTheme":
      return "Installing theme";
    case "mkdir":
      return "Creating directory";
    case "mv":
      return "Moving files";
    case "rm":
      return "Removing file";
    case "rmdir":
      return "Removing directory";
    case "resetData":
      return "Resetting WordPress data";
    case "runPHP":
      return "Running PHP";
    case "runSQL":
      return "Executing SQL queries";
    case "setSiteLanguage":
      return "Setting site language";
    case "setSiteOptions":
      return "Setting site options";
    case "unzip":
      return "Extracting ZIP file";
    case "wp-cli":
      return "Running WP-CLI";
    case "writeFiles":
      return "Writing files";
  }
  return nt(e);
}
function Fo(e, t) {
  switch (e.type) {
    case "applyContentBaseline":
      return [
        {
          step: "resetData",
          contentTypes: Co(
            e.contentBaseline
          )
        }
      ];
    case "applyUsersBaseline":
      return Io();
    case "defineWpConfigConsts":
      return [
        {
          step: "defineWpConfigConsts",
          consts: e.consts
        }
      ];
    case "setSiteOptions":
      return [
        {
          step: "setSiteOptions",
          options: e.options
        }
      ];
    case "installTheme":
      return [Qt(e.theme, e.active)];
    case "installPlugin":
      return [Gt(e.plugin)];
    case "installMuPlugin":
      return Vo(e.muPlugin, e.sourcePath);
    case "installFonts":
      return Zo(e.fonts, t);
    case "importMedia":
      return Zt(
        [e.media],
        e.sourcePath,
        t
      );
    case "defineRoles":
      return [Yo(e.roles)];
    case "defineUsers":
      return [Jo(e.users)];
    case "definePostTypes":
      return Ho(e.postTypes);
    case "importContent":
      return Jt(
        e.content,
        e.sourcePath,
        t
      );
    case "setSiteLanguage":
      return [
        {
          step: "setSiteLanguage",
          language: e.language
        }
      ];
    case "runStep":
      return Wo(
        e.step,
        e.sourcePath,
        t
      );
    default:
      return;
  }
}
function Co(e) {
  const t = Yt(e);
  return ot.filter(
    (o) => !t.includes(o)
  );
}
function Yt(e) {
  return e === "keep-all" ? ot : e === "empty" ? [] : ut(e);
}
function Io() {
  return [
    {
      step: "runPHP",
      code: `<?php
			require '/wordpress/wp-load.php';
			require_once ABSPATH . 'wp-admin/includes/user.php';

			$user_ids = get_users(['fields' => 'ID']);
			foreach ($user_ids as $user_id) {
				wp_delete_user((int) $user_id);
			}

			$reset_sequence_if_empty = static function($table_name) use ($wpdb) {
				$count = $wpdb->get_var("SELECT COUNT(*) FROM {$table_name}");
				if ((int) $count !== 0) {
					return;
				}
				if (isset($GLOBALS['@pdo'])) {
					$statement = $GLOBALS['@pdo']->prepare(
						'DELETE FROM SQLITE_SEQUENCE WHERE NAME = :table_name'
					);
					$statement->execute([':table_name' => $table_name]);
					return;
				}
				$wpdb->query("ALTER TABLE {$table_name} AUTO_INCREMENT = 1");
			};

			$reset_sequence_if_empty($wpdb->users);
			$reset_sequence_if_empty($wpdb->usermeta);
			`
    }
  ];
}
function Jt(e, t, o) {
  switch (e.type) {
    case "mysql-dump":
      return ut(e.source).map((n, l) => ({
        step: "runSql",
        sql: Ne(
          n,
          `${t}.source[${l}]`
        )
      }));
    case "wxr":
      return Uo(e, t);
    case "posts":
      return zo(e, t, o);
    default:
      return;
  }
}
function Uo(e, t) {
  const o = e.authorsMode ?? (e.importUsers ? "create" : "default-author"), n = e.importUsers ?? o === "create";
  return ut(e.source).map((l, s) => {
    const r = {
      step: "importWxr",
      file: Ne(
        l,
        `${t}.source[${s}]`
      ),
      fetchAttachments: e.staticAssets !== "hotlink",
      rewriteUrls: e.urlsMode !== "preserve",
      importComments: e.importComments ?? !1,
      authorsMode: o,
      importUsers: n
    };
    return e.urlsMap !== void 0 && (r.urlMapping = e.urlsMap), e.authorsMap !== void 0 && (r.authorsMap = e.authorsMap), e.defaultAuthorUsername !== void 0 && (r.defaultAuthorUsername = e.defaultAuthorUsername), r;
  });
}
function Wo(e, t, o) {
  switch (e.step) {
    case "activatePlugin":
      return [
        {
          step: "activatePlugin",
          pluginPath: e.pluginPath,
          pluginName: e.humanReadableName
        }
      ];
    case "activateTheme":
      return [
        {
          step: "activateTheme",
          themeFolderName: e.themeDirectoryName
        }
      ];
    case "cp":
      return [
        {
          step: "cp",
          fromPath: Ee(e.fromPath),
          toPath: Ee(e.toPath)
        }
      ];
    case "defineConstants":
      return [
        {
          step: "defineWpConfigConsts",
          consts: e.constants
        }
      ];
    case "enableMultisite":
      return [
        {
          step: "enableMultisite"
        }
      ];
    case "importContent":
      return Do(e, o);
    case "importMedia":
      return Mo(e, t, o);
    case "importThemeStarterContent":
      return [
        {
          step: "importThemeStarterContent",
          themeSlug: e.themeSlug
        }
      ];
    case "installPlugin":
      return [Gt(e)];
    case "installTheme":
      return [Qt(e, e.active ?? !0)];
    case "mkdir":
      return [
        {
          step: "mkdir",
          path: Ee(e.path)
        }
      ];
    case "mv":
      return [
        {
          step: "mv",
          fromPath: Ee(e.fromPath),
          toPath: Ee(e.toPath)
        }
      ];
    case "rm":
      return [
        {
          step: "rm",
          path: Ee(e.path)
        }
      ];
    case "rmdir":
      return [
        {
          step: "rmdir",
          path: Ee(e.path)
        }
      ];
    case "resetData":
      return [
        {
          step: "resetData",
          contentTypes: e.contentTypes
        }
      ];
    case "runPHP":
      return Bo(e, t, o);
    case "runSQL":
      return [
        {
          step: "runSql",
          sql: Ne(
            e.source,
            "runSQL.source"
          )
        }
      ];
    case "setSiteLanguage":
      return [
        {
          step: "setSiteLanguage",
          language: e.language
        }
      ];
    case "setSiteOptions":
      return [
        {
          step: "setSiteOptions",
          options: e.options
        }
      ];
    case "wp-cli":
      return [
        {
          step: "wp-cli",
          command: e.command,
          wpCliPath: e.wpCliPath
        }
      ];
    case "unzip":
      return [
        {
          step: "unzip",
          zipFile: Ne(
            e.zipFile,
            "unzip.zipFile"
          ),
          extractToPath: Ee(e.extractToPath)
        }
      ];
    case "writeFiles":
      return Go(e);
    default:
      return;
  }
}
function Do(e, t) {
  const o = [];
  for (const [n, l] of e.content.entries()) {
    const s = Jt(
      l,
      `importContent.content[${n}]`,
      t
    );
    if (!s)
      return;
    o.push(...s);
  }
  return o;
}
function Bo(e, t, o) {
  if (xe(e.code))
    return e.env ? [
      {
        step: "runPHPWithOptions",
        options: {
          code: e.code.content,
          env: e.env
        }
      }
    ] : [
      {
        step: "runPHP",
        code: e.code
      }
    ];
  const n = Sr(o, "blueprint-run-php", "php");
  return [
    {
      step: "writeFile",
      path: n,
      data: Ne(
        e.code,
        `${t}/code`
      )
    },
    {
      step: "runPHPWithOptions",
      options: {
        code: `<?php require ${JSON.stringify(n)};`,
        env: e.env || {}
      }
    }
  ];
}
function Mo(e, t, o) {
  return Zt(e.media, `${t}/media`, o);
}
function Vo(e, t) {
  const o = ln(e, t), n = Kt(e, t);
  return pt(n) ? [
    {
      step: "writeFiles",
      writeToPath: o,
      filesTree: n
    }
  ] : [
    {
      step: "writeFile",
      path: o,
      data: n
    }
  ];
}
function zo(e, t, o) {
  const n = [], l = [], s = [], r = Array.isArray(e.source), u = r ? e.source : [e.source];
  for (const [f, h] of u.entries()) {
    const _ = r ? `${t}.source[${f}]` : `${t}.source`;
    if (es(h)) {
      const y = Sr(o, "blueprint-post-content");
      n.push({
        step: "writeFile",
        path: y,
        data: Ne(h, _)
      }), s.push({
        path: y,
        post_title: "Untitled Post",
        post_type: "post"
      });
      continue;
    }
    l.push({ ...h });
  }
  return l.length === 0 && s.length === 0 || n.push({
    step: "runPHPWithOptions",
    options: {
      code: tn,
      env: {
        BLUEPRINT_POSTS: JSON.stringify(l),
        BLUEPRINT_POST_FILES: JSON.stringify(s),
        BLUEPRINT_URLS_MODE: e.urlsMode || "rewrite",
        BLUEPRINT_URLS_MAP: JSON.stringify(e.urlsMap || {})
      }
    }
  }), n;
}
function Zt(e, t, o) {
  const n = [], l = [];
  for (const [s, r] of e.entries()) {
    const u = r && typeof r == "object" && "source" in r ? r : { source: r }, f = `${t}[${s}]`, h = lt(u.source, f), _ = Sr(o, "blueprint-media");
    n.push({
      step: "writeFile",
      path: _,
      data: Ne(u.source, f)
    });
    const y = { path: _, filename: h };
    for (const P of ["title", "description", "alt", "caption"])
      u[P] !== void 0 && (y[P] = u[P]);
    l.push(y);
  }
  return l.length === 0 || n.push({
    step: "runPHPWithOptions",
    options: {
      code: sn,
      env: {
        BLUEPRINT_MEDIA: JSON.stringify(l)
      }
    }
  }), n;
}
function Ho(e) {
  return Object.entries(e).flatMap(([t, o], n) => {
    const l = `blueprint-post-type-${n}`, s = `/wordpress/wp-content/mu-plugins/${l}.php`;
    if (typeof o == "string") {
      const u = `/wordpress/wp-content/mu-plugins/${l}.json`;
      return [
        {
          step: "writeFile",
          path: u,
          data: Ne(
            o,
            `postTypes.${JSON.stringify(t)}`
          )
        },
        {
          step: "writeFile",
          path: s,
          data: {
            resource: "literal",
            name: `${l}.php`,
            contents: Ko(t, u)
          }
        }
      ];
    }
    const r = { ...o };
    return r.label === void 0 && (r.label = kr(t)), [
      {
        step: "writeFile",
        path: s,
        data: {
          resource: "literal",
          name: `${l}.php`,
          contents: Xo(
            t,
            r
          )
        }
      }
    ];
  });
}
function Yo(e) {
  return {
    step: "runPHPWithOptions",
    options: {
      code: en,
      env: {
        BLUEPRINT_ROLES: JSON.stringify(e)
      }
    }
  };
}
function Jo(e) {
  return {
    step: "runPHPWithOptions",
    options: {
      code: rn,
      env: {
        BLUEPRINT_USERS: JSON.stringify(e)
      }
    }
  };
}
function Zo(e, t) {
  const o = [], n = [], l = {};
  let s = 0;
  for (const [r, u] of Object.entries(e)) {
    const f = `fonts.${JSON.stringify(r)}`;
    if (es(u)) {
      const _ = Yr(
        u,
        `${f}.source`,
        r,
        o,
        l,
        s++,
        t
      ), y = kr(r);
      n.push({
        slug: r,
        name: y,
        font_families: [
          {
            font_family_settings: {
              name: y,
              slug: r,
              fontFamily: y,
              fontFace: [
                {
                  fontFamily: y,
                  src: _
                }
              ]
            }
          }
        ]
      });
      continue;
    }
    const h = Ot(u);
    h.slug = r, h.name = h.name || kr(r), h.font_families = (h.font_families || []).map(
      (_, y) => {
        const P = Ot(_), k = {
          ...P.font_family_settings || {}
        };
        return Array.isArray(k.fontFace) && (k.fontFace = k.fontFace.map(
          (q, m) => {
            const j = { ...q };
            return j.src = Qo(
              j.src,
              `${f}.font_families[${y}].font_family_settings.fontFace[${m}].src`,
              k.slug || r,
              o,
              l,
              () => s++,
              t
            ), j;
          }
        )), P.font_family_settings = k, P;
      }
    ), n.push(h);
  }
  return n.length === 0 || o.push({
    step: "runPHPWithOptions",
    options: {
      code: on,
      env: {
        BLUEPRINT_FONT_COLLECTIONS: JSON.stringify(n),
        BLUEPRINT_FONT_FILES: JSON.stringify(l)
      }
    }
  }), o;
}
function Go(e) {
  const t = [];
  for (const [o, n] of Object.entries(e.files)) {
    const l = Ee(o), s = Kt(
      n,
      `writeFiles.files[${JSON.stringify(o)}]`
    );
    pt(s) ? t.push({
      step: "writeFiles",
      writeToPath: l,
      filesTree: s
    }) : t.push({
      step: "writeFile",
      path: l,
      data: s
    });
  }
  return t;
}
function Qo(e, t, o, n, l, s, r) {
  return Array.isArray(e) ? e.map(
    (u, f) => Yr(
      u,
      `${t}[${f}]`,
      o,
      n,
      l,
      s(),
      r
    )
  ) : Yr(
    e,
    t,
    o,
    n,
    l,
    s(),
    r
  );
}
function Yr(e, t, o, n, l, s, r) {
  const u = lt(e, t);
  if (!/\.(woff2|woff|ttf|otf)$/i.test(u))
    throw new $e(
      t,
      "Blueprint v2 font sources must reference .woff2, .woff, .ttf, or .otf files."
    );
  const f = `font-${s}`, h = Sr(r, "blueprint-font");
  return n.push({
    step: "writeFile",
    path: h,
    data: Ne(e, t)
  }), l[`blueprint-font-file:${f}`] = {
    path: h,
    filename: u
  }, `blueprint-font-file:${f}`;
}
function Xo(e, t) {
  return `<?php
add_action('init', function () {
	register_post_type(${JSON.stringify(e)}, json_decode(${JSON.stringify(
    JSON.stringify(t)
  )}, true));
}, 0);
`;
}
function Ko(e, t) {
  return `<?php
add_action('init', function () {
	$args = json_decode(file_get_contents(__DIR__ . '/${Le(t)}'), true);
	if (!is_array($args)) {
		$args = array();
	}
	if (!isset($args['label'])) {
		$args['label'] = ${JSON.stringify(kr(e))};
	}
	register_post_type(${JSON.stringify(e)}, $args);
}, 0);
`;
}
const en = `<?php
require '/wordpress/wp-load.php';

$roles = json_decode(getenv('BLUEPRINT_ROLES') ?: '[]', true);
if (!is_array($roles)) {
	throw new Exception('Invalid Blueprint roles payload.');
}

foreach ($roles as $role) {
	if (empty($role['name']) || !is_string($role['name'])) {
		continue;
	}
	$role_name = $role['name'];
	$display_name = $role['display_name'] ?? ucfirst($role_name);
	$capabilities = $role['capabilities'] ?? array();
	if (!get_role($role_name)) {
		add_role($role_name, $display_name, array('read' => true));
	}
	$role_object = get_role($role_name);
	if (!$role_object) {
		throw new Exception('Could not create Blueprint role: ' . $role_name);
	}
	foreach ($capabilities as $capability => $grant) {
		if (filter_var($grant, FILTER_VALIDATE_BOOLEAN)) {
			$role_object->add_cap($capability);
		} else {
			$role_object->remove_cap($capability);
		}
	}
}
`, rn = `<?php
require '/wordpress/wp-load.php';

$users = json_decode(getenv('BLUEPRINT_USERS') ?: '[]', true);
if (!is_array($users)) {
	throw new Exception('Invalid Blueprint users payload.');
}

foreach ($users as $user) {
	if (empty($user['username']) || !is_string($user['username'])) {
		continue;
	}
	$username = $user['username'];
	$existing = get_user_by('login', $username);
	if ($existing) {
		$user_id = $existing->ID;
	} else {
		$email = $user['email'] ?? $username . '@example.com';
		$password = $user['password'] ?? wp_generate_password(24, true, true);
		$user_id = wp_create_user($username, $password, $email);
		if (is_wp_error($user_id)) {
			throw new Exception($user_id->get_error_message());
		}
	}
	$user_object = new WP_User($user_id);
	if (!empty($user['role']) && is_string($user['role'])) {
		$user_object->set_role($user['role']);
	}
	foreach (($user['meta'] ?? array()) as $meta_key => $meta_value) {
		update_user_meta($user_id, $meta_key, $meta_value);
	}
}
`, tn = `<?php
require '/wordpress/wp-load.php';

$posts = json_decode(getenv('BLUEPRINT_POSTS') ?: '[]', true);
$post_files = json_decode(getenv('BLUEPRINT_POST_FILES') ?: '[]', true);
$urls_mode = getenv('BLUEPRINT_URLS_MODE') ?: 'rewrite';
$urls_map = json_decode(getenv('BLUEPRINT_URLS_MAP') ?: '{}', true);

if (!is_array($posts) || !is_array($post_files) || !is_array($urls_map)) {
	throw new Exception('Invalid Blueprint posts payload.');
}

$blueprint_temp_files = array();
foreach ($post_files as $file) {
	if (is_array($file) && !empty($file['path']) && is_string($file['path'])) {
		$blueprint_temp_files[] = $file['path'];
	}
}

try {
	foreach ($post_files as $file) {
		$source_path = $file['path'] ?? '';
		if (!$source_path || !is_readable($source_path)) {
			throw new Exception('Post content source is not readable: ' . $source_path);
		}
		$posts[] = array(
			'post_title' => $file['post_title'] ?? 'Untitled Post',
			'post_content' => file_get_contents($source_path),
			'post_status' => 'publish',
			'post_type' => $file['post_type'] ?? 'post',
		);
	}

	$default_author = blueprint_default_post_author();
	wp_set_current_user($default_author);

	foreach ($posts as $post) {
		if (!is_array($post)) {
			throw new Exception('Each Blueprint post must be an object.');
		}

		$post = blueprint_prepare_post($post, $default_author, $urls_mode, $urls_map);
		$post_tags = $post['post_tags'] ?? null;
		$page_template = $post['page_template'] ?? null;
		$tax_input = $post['tax_input'] ?? null;
		unset($post['post_tags'], $post['page_template'], $post['tax_input']);

		$post_id = wp_insert_post(wp_slash($post), true);
		if (is_wp_error($post_id)) {
			throw new Exception($post_id->get_error_message());
		}

		if (is_array($post_tags)) {
			blueprint_set_terms($post_id, 'post_tag', $post_tags);
		}
		if (is_array($tax_input)) {
			foreach ($tax_input as $taxonomy => $terms) {
				if (taxonomy_exists($taxonomy) && is_array($terms)) {
					blueprint_set_terms($post_id, $taxonomy, $terms);
				}
			}
		}
		if ($page_template && ($post['post_type'] ?? 'post') === 'page') {
			update_post_meta($post_id, '_wp_page_template', $page_template);
		}
	}
} finally {
	blueprint_cleanup_post_temp_files($blueprint_temp_files);
}

/**
 * Builds the wp_insert_post() payload for one Blueprint post.
 */
function blueprint_prepare_post(array $post, int $default_author, string $urls_mode, array $urls_map): array {
	if (!isset($post['post_author'])) {
		$post['post_author'] = $default_author;
	} else {
		$post['post_author'] = (int) $post['post_author'];
		if ($post['post_author'] <= 0 || !get_userdata($post['post_author'])) {
			$post['post_author'] = $default_author;
		}
	}

	if (isset($post['post_parent_name']) && !isset($post['post_parent'])) {
		$post['post_parent'] = blueprint_find_parent_post_id(
			$post['post_parent_name'],
			$post['post_type'] ?? 'page'
		);
	}
	unset($post['post_parent_name']);

	if (isset($post['post_category']) && is_array($post['post_category'])) {
		$post['post_category'] = blueprint_ensure_terms('category', $post['post_category']);
	}

	foreach (array('post_content', 'post_excerpt', 'guid') as $field) {
		if (isset($post[$field]) && is_string($post[$field])) {
			$post[$field] = blueprint_rewrite_urls($post[$field], $urls_mode, $urls_map);
		}
	}
	if (isset($post['meta_input']) && is_array($post['meta_input'])) {
		$post['meta_input'] = blueprint_rewrite_urls($post['meta_input'], $urls_mode, $urls_map);
	}

	return $post;
}

/**
 * Returns the author used when imported post data omits one.
 */
function blueprint_default_post_author(): int {
	$admins = get_users(array(
		'role' => 'administrator',
		'number' => 1,
		'orderby' => 'ID',
		'order' => 'ASC',
		'fields' => 'ID',
	));
	if (!empty($admins)) {
		return (int) $admins[0];
	}

	$users = get_users(array(
		'number' => 1,
		'orderby' => 'ID',
		'order' => 'ASC',
		'fields' => 'ID',
	));
	if (!empty($users)) {
		return (int) $users[0];
	}

	$existing = get_user_by('login', 'blueprint-author');
	if ($existing) {
		return (int) $existing->ID;
	}

	$user_id = wp_create_user(
		'blueprint-author',
		wp_generate_password(24, true, true),
		'blueprint-author@example.com'
	);
	if (is_wp_error($user_id)) {
		throw new Exception($user_id->get_error_message());
	}
	return (int) $user_id;
}

/**
 * Resolves a parent post by title for hierarchical post declarations.
 */
function blueprint_find_parent_post_id(string $name, string $post_type): int {
	$parent = get_page_by_path(sanitize_title($name), OBJECT, $post_type);
	if (!$parent) {
		$parent = get_page_by_title($name, OBJECT, $post_type);
	}
	if (!$parent) {
		throw new Exception('Could not resolve post_parent_name: ' . $name);
	}
	return (int) $parent->ID;
}

/**
 * Ensures and assigns taxonomy terms for one imported post.
 */
function blueprint_set_terms(int $post_id, string $taxonomy, array $terms): void {
	$term_ids = blueprint_ensure_terms($taxonomy, $terms);
	if (!empty($term_ids)) {
		$result = wp_set_object_terms($post_id, $term_ids, $taxonomy, false);
		if (is_wp_error($result)) {
			throw new Exception($result->get_error_message());
		}
	}
}

/**
 * Creates missing terms and returns IDs ready for wp_set_post_terms().
 */
function blueprint_ensure_terms(string $taxonomy, array $terms): array {
	$term_ids = array();
	foreach ($terms as $term_name) {
		if (!is_string($term_name) || $term_name === '') {
			continue;
		}
		$term = get_term_by('slug', sanitize_title($term_name), $taxonomy);
		if (!$term) {
			$term = get_term_by('name', $term_name, $taxonomy);
		}
		if (!$term) {
			$created = wp_insert_term($term_name, $taxonomy, array(
				'slug' => sanitize_title($term_name),
			));
			if (is_wp_error($created)) {
				throw new Exception($created->get_error_message());
			}
			$term_ids[] = (int) $created['term_id'];
			continue;
		}
		$term_ids[] = (int) $term->term_id;
	}
	return $term_ids;
}

/**
 * Applies the requested URL-preservation or URL-rewrite policy recursively.
 */
function blueprint_rewrite_urls($value, string $urls_mode, array $urls_map) {
	if ($urls_mode === 'preserve' || empty($urls_map)) {
		return $value;
	}
	if (is_string($value)) {
		return strtr($value, $urls_map);
	}
	if (is_array($value)) {
		foreach ($value as $key => $item) {
			$value[$key] = blueprint_rewrite_urls($item, $urls_mode, $urls_map);
		}
		return $value;
	}
	return $value;
}

/**
 * Removes temporary files used while importing file-backed posts.
 */
function blueprint_cleanup_post_temp_files(array $paths): void {
	foreach (array_unique($paths) as $path) {
		if (is_string($path) && file_exists($path)) {
			@unlink($path);
		}
	}
}
`, sn = `<?php
require '/wordpress/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/image.php';
require_once ABSPATH . 'wp-admin/includes/file.php';

$media_items = json_decode(getenv('BLUEPRINT_MEDIA') ?: '[]', true);
if (!is_array($media_items)) {
	throw new Exception('Invalid Blueprint media payload.');
}

$blueprint_temp_files = array();
foreach ($media_items as $item) {
	if (is_array($item) && !empty($item['path']) && is_string($item['path'])) {
		$blueprint_temp_files[] = $item['path'];
	}
}

try {
	foreach ($media_items as $item) {
		$source_path = $item['path'] ?? '';
		if (!$source_path || !is_readable($source_path)) {
			throw new Exception('Media source is not readable: ' . $source_path);
		}

		$uploads = wp_upload_dir();
		if (!empty($uploads['error'])) {
			throw new Exception($uploads['error']);
		}
		if (!wp_mkdir_p($uploads['path'])) {
			throw new Exception('Could not create uploads directory: ' . $uploads['path']);
		}

		$filename = basename($item['filename'] ?? $source_path);
		if (!is_string($filename) || basename($filename) !== $filename || sanitize_file_name($filename) !== $filename) {
			throw new Exception('Invalid Blueprint media filename: must already be a valid filename.');
		}
		$filename = wp_unique_filename($uploads['path'], $filename);
		$target_path = trailingslashit($uploads['path']) . $filename;
		if (!copy($source_path, $target_path)) {
			throw new Exception('Could not copy media file to uploads directory.');
		}

		$filetype = wp_check_filetype($filename, null);
		$attachment = array(
			'guid' => trailingslashit($uploads['url']) . $filename,
			'post_mime_type' => $filetype['type'] ?: 'application/octet-stream',
			'post_title' => $item['title'] ?? preg_replace('/\\.[^.]+$/', '', $filename),
			'post_content' => $item['description'] ?? '',
			'post_excerpt' => $item['caption'] ?? '',
			'post_status' => 'inherit',
		);

		$attachment_id = wp_insert_attachment($attachment, $target_path, 0, true);
		if (is_wp_error($attachment_id)) {
			throw new Exception($attachment_id->get_error_message());
		}

		$metadata = wp_generate_attachment_metadata($attachment_id, $target_path);
		if (!is_wp_error($metadata) && !empty($metadata)) {
			wp_update_attachment_metadata($attachment_id, $metadata);
		}
		if (array_key_exists('alt', $item)) {
			update_post_meta($attachment_id, '_wp_attachment_image_alt', $item['alt']);
		}
	}
} finally {
	blueprint_cleanup_media_temp_files($blueprint_temp_files);
}

/**
 * Removes temporary files used while importing media attachments.
 */
function blueprint_cleanup_media_temp_files(array $paths): void {
	foreach (array_unique($paths) as $path) {
		if (is_string($path) && file_exists($path)) {
			@unlink($path);
		}
	}
}
`, on = `<?php
require '/wordpress/wp-load.php';

$collections = json_decode(getenv('BLUEPRINT_FONT_COLLECTIONS') ?: '[]', true);
$files = json_decode(getenv('BLUEPRINT_FONT_FILES') ?: '{}', true);

if (!is_array($collections) || !is_array($files)) {
	throw new Exception('Invalid Blueprint fonts payload.');
}
if (!function_exists('wp_get_font_dir') || !post_type_exists('wp_font_family') || !post_type_exists('wp_font_face')) {
	throw new Exception('Blueprint fonts require WordPress 6.5 or newer.');
}

/**
 * Requires a Blueprint slug field to already be a WordPress slug.
 */
function blueprint_require_valid_slug(string $slug, string $field): string {
	if ($slug === '' || sanitize_title($slug) !== $slug) {
		throw new Exception('Invalid Blueprint ' . $field . ': must already be a valid slug.');
	}
	return $slug;
}

$blueprint_temp_files = blueprint_font_temp_files($files);
try {
	$font_dir = wp_get_font_dir();
	if (!empty($font_dir['error'])) {
		throw new Exception($font_dir['error']);
	}
	if (!wp_mkdir_p($font_dir['basedir'])) {
		throw new Exception('Could not create font directory: ' . $font_dir['basedir']);
	}

	$registered_collections = array();
	foreach ($collections as $collection) {
		if (!is_array($collection) || empty($collection['slug']) || !is_string($collection['slug'])) {
			throw new Exception('Each Blueprint font collection must have a slug.');
		}

		$slug = blueprint_require_valid_slug($collection['slug'], 'font collection slug');
		$families = isset($collection['font_families']) && is_array($collection['font_families'])
			? $collection['font_families']
			: array();

		foreach ($families as $family_index => $family) {
			if (!is_array($family) || !isset($family['font_family_settings']) || !is_array($family['font_family_settings'])) {
				throw new Exception('Each Blueprint font family must include font_family_settings.');
			}

			$settings = $family['font_family_settings'];
			$family_id = blueprint_upsert_font_family($settings);
			if (!empty($settings['fontFace']) && is_array($settings['fontFace'])) {
				foreach ($settings['fontFace'] as $face_index => $face) {
					if (!is_array($face)) {
						throw new Exception('Each Blueprint fontFace entry must be an object.');
					}
					$prepared_face = blueprint_prepare_font_face($face, $files, $font_dir);
					blueprint_upsert_font_face($family_id, $prepared_face['settings'], $prepared_face['files']);
					$settings['fontFace'][$face_index] = $prepared_face['settings'];
				}
			}
			$families[$family_index]['font_family_settings'] = $settings;
		}

		$collection_args = array(
			'name' => $collection['name'] ?? blueprint_default_display_name_from_slug($slug),
			'font_families' => $families,
		);
		$categories = blueprint_collect_font_categories($families);
		if (!empty($categories)) {
			$collection_args['categories'] = $categories;
		}
		$registered_collections[$slug] = $collection_args;
		blueprint_register_font_collection($slug, $collection_args);
	}

	blueprint_write_font_collections_mu_plugin($registered_collections);
} finally {
	blueprint_cleanup_font_temp_files($blueprint_temp_files);
}

/**
 * Creates or updates a WordPress font-family post for a font collection.
 */
function blueprint_upsert_font_family(array $settings): int {
	foreach (array('name', 'slug', 'fontFamily') as $field) {
		if (empty($settings[$field]) || !is_string($settings[$field])) {
			throw new Exception('Font family setting "' . $field . '" is required.');
		}
	}

	$slug = blueprint_require_valid_slug($settings['slug'], 'font family slug');
	$post_content = $settings;
	unset($post_content['name'], $post_content['slug']);

	$existing = get_posts(array(
		'post_type' => 'wp_font_family',
		'name' => $slug,
		'post_status' => 'any',
		'numberposts' => 1,
	));
	$post = array(
		'post_type' => 'wp_font_family',
		'post_status' => 'publish',
		'post_title' => $settings['name'],
		'post_name' => $slug,
		'post_content' => wp_json_encode($post_content),
	);
	if (!empty($existing)) {
		$post['ID'] = $existing[0]->ID;
	}

	$post_id = wp_insert_post(wp_slash($post), true);
	if (is_wp_error($post_id)) {
		throw new Exception($post_id->get_error_message());
	}
	return (int) $post_id;
}

/**
 * Converts Blueprint font-face settings into WordPress font-library fields.
 */
function blueprint_prepare_font_face(array $settings, array $files, array $font_dir): array {
	if (empty($settings['fontFamily']) || empty($settings['src'])) {
		throw new Exception('Font face settings require fontFamily and src.');
	}

	$srcs = is_array($settings['src']) ? $settings['src'] : array($settings['src']);
	$processed_srcs = array();
	$file_meta = array();

	foreach ($srcs as $src) {
		if (is_string($src) && isset($files[$src])) {
			$copied = blueprint_copy_font_file($files[$src], $font_dir);
			$processed_srcs[] = $copied['url'];
			$file_meta[] = $copied['relative'];
			continue;
		}
		$processed_srcs[] = $src;
	}

	$settings['src'] = count($processed_srcs) === 1 ? $processed_srcs[0] : $processed_srcs;
	return array(
		'settings' => $settings,
		'files' => $file_meta,
	);
}

/**
 * Copies one materialized font binary into the WordPress uploads directory.
 */
function blueprint_copy_font_file(array $file, array $font_dir): array {
	$source_path = $file['path'] ?? '';
	if (!$source_path || !is_readable($source_path)) {
		throw new Exception('Font source is not readable: ' . $source_path);
	}

	$filename = $file['filename'] ?? basename($source_path);
	if (!is_string($filename) || basename($filename) !== $filename || sanitize_file_name($filename) !== $filename) {
		throw new Exception('Invalid Blueprint font filename: must already be a valid filename.');
	}
	if (!preg_match('/\\.(woff2|woff|ttf|otf)$/i', $filename)) {
		throw new Exception('Unsupported font file extension: ' . $filename);
	}

	$unique_filename = wp_unique_filename($font_dir['basedir'], $filename);
	$target_path = trailingslashit($font_dir['basedir']) . $unique_filename;
	if (!copy($source_path, $target_path)) {
		throw new Exception('Could not copy font file to fonts directory.');
	}

	return array(
		'url' => trailingslashit($font_dir['baseurl']) . $unique_filename,
		'relative' => $unique_filename,
	);
}

/**
 * Creates or updates a font-face post belonging to a font family.
 */
function blueprint_upsert_font_face(int $family_id, array $settings, array $file_meta): int {
	$title = blueprint_font_face_slug($settings);
	$existing = get_posts(array(
		'post_type' => 'wp_font_face',
		'post_parent' => $family_id,
		'title' => $title,
		'post_status' => 'any',
		'numberposts' => 1,
	));

	$post = array(
		'post_type' => 'wp_font_face',
		'post_parent' => $family_id,
		'post_status' => 'publish',
		'post_title' => $title,
		'post_name' => sanitize_title($title),
		'post_content' => wp_json_encode($settings),
	);
	if (!empty($existing)) {
		$post['ID'] = $existing[0]->ID;
	}

	$post_id = wp_insert_post(wp_slash($post), true);
	if (is_wp_error($post_id)) {
		throw new Exception($post_id->get_error_message());
	}

	delete_post_meta($post_id, '_wp_font_face_file');
	foreach ($file_meta as $relative_path) {
		add_post_meta($post_id, '_wp_font_face_file', $relative_path);
	}
	return (int) $post_id;
}

/**
 * Builds the stable slug used to find an existing font-face post.
 */
function blueprint_font_face_slug(array $settings): string {
	if (class_exists('WP_Font_Utils') && method_exists('WP_Font_Utils', 'get_font_face_slug')) {
		return WP_Font_Utils::get_font_face_slug($settings);
	}
	$parts = array($settings['fontFamily'] ?? 'font');
	foreach (array('fontStyle', 'fontWeight', 'fontStretch') as $field) {
		if (!empty($settings[$field])) {
			$parts[] = (string) $settings[$field];
		}
	}
	return implode('-', $parts);
}

/**
 * Collects category slugs declared by all families in a collection.
 */
function blueprint_collect_font_categories(array $families): array {
	$categories = array();
	foreach ($families as $family) {
		foreach (($family['categories'] ?? array()) as $category) {
			if (!is_string($category) || $category === '') {
				continue;
			}
			$slug = blueprint_require_valid_slug($category, 'font category slug');
			$categories[$slug] = array(
				'name' => blueprint_default_display_name_from_slug($slug),
				'slug' => $slug,
			);
		}
	}
	return array_values($categories);
}

/**
 * Registers collection metadata after font posts have been imported.
 */
function blueprint_register_font_collection(string $slug, array $collection_args): void {
	if (!function_exists('wp_register_font_collection') || !class_exists('WP_Font_Library')) {
		return;
	}
	$library = WP_Font_Library::get_instance();
	if ($library->get_font_collection($slug) && function_exists('wp_unregister_font_collection')) {
		wp_unregister_font_collection($slug);
	}
	$result = wp_register_font_collection($slug, $collection_args);
	if (is_wp_error($result)) {
		throw new Exception($result->get_error_message());
	}
}

/**
 * Persists imported font collections so they are registered on every boot.
 */
function blueprint_write_font_collections_mu_plugin(array $collections): void {
	if (empty($collections)) {
		return;
	}
	$dir = WP_CONTENT_DIR . '/mu-plugins';
	if (!wp_mkdir_p($dir)) {
		throw new Exception('Could not create mu-plugins directory for font collections.');
	}
	$code = "<?php\\nadd_action('init', function () {\\n" .
		"\\tif (!function_exists('wp_register_font_collection') || !class_exists('WP_Font_Library')) {\\n\\t\\treturn;\\n\\t}\\n" .
		"\\t\\$collections = " . var_export($collections, true) . ";\\n" .
		"\\t\\$library = WP_Font_Library::get_instance();\\n" .
		"\\tforeach (\\$collections as \\$slug => \\$args) {\\n" .
		"\\t\\tif (\\$library->get_font_collection(\\$slug) && function_exists('wp_unregister_font_collection')) {\\n\\t\\t\\twp_unregister_font_collection(\\$slug);\\n\\t\\t}\\n" .
		"\\t\\twp_register_font_collection(\\$slug, \\$args);\\n" .
		"\\t}\\n" .
		"}, 0);\\n";
	file_put_contents($dir . '/blueprint-font-collections.php', $code);
}

/**
 * Converts a slug into the fallback label used by generated font settings.
 */
function blueprint_default_display_name_from_slug(string $slug): string {
	return ucwords(str_replace(array('-', '_'), ' ', $slug));
}

/**
 * Extracts temp paths from the materialized font-file map for cleanup.
 */
function blueprint_font_temp_files(array $files): array {
	$paths = array();
	foreach ($files as $file) {
		if (is_array($file) && !empty($file['path']) && is_string($file['path'])) {
			$paths[] = $file['path'];
		}
	}
	return $paths;
}

/**
 * Removes temporary files used while importing fonts.
 */
function blueprint_cleanup_font_temp_files(array $paths): void {
	foreach (array_unique($paths) as $path) {
		if (is_string($path) && file_exists($path)) {
			@unlink($path);
		}
	}
}
`;
function Gt(e) {
  const t = Xt(e), o = {
    step: "installPlugin",
    pluginData: at(t.source, "plugin"),
    options: nn(t)
  };
  return t.ifAlreadyInstalled && (o.ifAlreadyInstalled = t.ifAlreadyInstalled), o;
}
function nn(e) {
  const t = {
    activate: e.active ?? !0
  };
  return e.activationOptions && (t.activationOptions = e.activationOptions), (e.onError === "skip-plugin" || e.onError === "throw") && (t.onError = e.onError), e.targetDirectoryName && (t.targetFolderName = e.targetDirectoryName), e.humanReadableName && (t.humanReadableName = e.humanReadableName), t;
}
function Qt(e, t) {
  const o = Xt(e), n = {
    step: "installTheme",
    themeData: at(o.source, "theme"),
    options: an(o, t)
  };
  return o.ifAlreadyInstalled && (n.ifAlreadyInstalled = o.ifAlreadyInstalled), n;
}
function an(e, t) {
  const o = {
    activate: t,
    importStarterContent: e.importStarterContent ?? !1
  };
  return e.targetDirectoryName && (o.targetFolderName = e.targetDirectoryName), (e.onError === "skip-theme" || e.onError === "throw") && (o.onError = e.onError), e.humanReadableName && (o.humanReadableName = e.humanReadableName), o;
}
function Xt(e) {
  return e && typeof e == "object" && "source" in e && !xe(e) && !tr(e) && !sr(e) ? e : { source: e };
}
function pn(e) {
  if (typeof e == "string" && er(e) || xe(e) || tr(e) || sr(e))
    return e;
}
function at(e, t) {
  if (typeof e == "string") {
    if (Wt(e))
      return {
        resource: "zip",
        inner: {
          resource: "git:directory",
          url: e.trim().replace(/\/+$/, ""),
          ref: "HEAD"
        }
      };
    if (Ar(e))
      return { resource: "url", url: e };
    if (er(e))
      return {
        resource: "bundled",
        path: rr(e)
      };
    if (t === "wordpress")
      throw new $e(
        "wordpressVersion",
        "Unsupported Blueprint v2 WordPress data reference."
      );
    return fn(
      e,
      t === "plugin" ? "plugins" : "themes"
    );
  }
  if (xe(e))
    return {
      resource: "literal",
      name: e.filename,
      contents: e.content
    };
  if (tr(e))
    return {
      resource: "literal:directory",
      name: e.directoryName,
      files: ft(e.files)
    };
  if (sr(e))
    return {
      resource: "git:directory",
      url: e.gitRepository,
      ref: e.ref || "HEAD",
      path: e.pathInRepository || e.path || ""
    };
  throw new $e(
    t,
    "Unsupported Blueprint v2 data reference."
  );
}
function Ne(e, t) {
  if (typeof e == "string") {
    if (Ar(e))
      return { resource: "url", url: e };
    if (rs(e))
      return {
        resource: "vfs",
        path: Ee(e, t)
      };
    if (er(e))
      return {
        resource: "bundled",
        path: rr(e)
      };
    throw new $e(
      t,
      "Blueprint v2 file references must be URLs, execution-context paths, or target-site paths."
    );
  }
  if (xe(e))
    return {
      resource: "literal",
      name: e.filename,
      contents: e.content
    };
  throw new $e(
    t,
    "Unsupported Blueprint v2 file reference."
  );
}
function Kt(e, t) {
  if (typeof e == "string") {
    if (Ar(e))
      return { resource: "url", url: e };
    if (er(e))
      return {
        resource: "bundled",
        path: rr(e)
      };
    throw new $e(
      t,
      "Blueprint v2 writable data references must be URLs or execution-context paths."
    );
  }
  if (xe(e))
    return {
      resource: "literal",
      name: e.filename,
      contents: e.content
    };
  if (tr(e))
    return {
      resource: "literal:directory",
      name: e.directoryName,
      files: ft(e.files)
    };
  if (sr(e))
    return {
      resource: "git:directory",
      url: e.gitRepository,
      ref: e.ref || "HEAD",
      path: e.pathInRepository || e.path || ""
    };
  throw new $e(
    t,
    "Unsupported Blueprint v2 writable data reference."
  );
}
function pt(e) {
  return e.resource === "literal:directory" || e.resource === "git:directory";
}
function ln(e, t) {
  const o = "/wordpress/wp-content/mu-plugins";
  if (xe(e))
    return G(o, e.filename);
  if (tr(e))
    return G(o, e.directoryName);
  if (sr(e))
    return G(
      o,
      un(e, t)
    );
  if (typeof e == "string")
    return G(
      o,
      lt(e, t)
    );
  throw new $e(
    t,
    "Unsupported Blueprint v2 mu-plugin data reference."
  );
}
function es(e) {
  return typeof e == "string" || xe(e);
}
function Sr(e, t, o) {
  const n = o ? `.${o}` : "";
  return `/tmp/${t}-${e.nextTempFileIndex++}${n}`;
}
function lt(e, t) {
  if (typeof e == "string") {
    if (Ar(e))
      return Le(new URL(e).pathname);
    if (er(e))
      return Le(rr(e));
    if (rs(e))
      return Le(Ee(e, t));
  }
  if (xe(e))
    return e.filename;
  throw new $e(
    t,
    "Blueprint v2 file references must be URLs, execution-context paths, target-site paths, or inline files."
  );
}
function un(e, t) {
  const o = e.pathInRepository || e.path;
  if (o) {
    if (ts(o))
      throw new $e(
        `${t}.pathInRepository`,
        "Blueprint v2 git paths must not contain parent directory segments."
      );
    return Le(o);
  }
  return Le(new URL(e.gitRepository).pathname);
}
function kr(e) {
  return e.replace(/[-_]+/g, " ").replace(/\b\w/g, (t) => t.toUpperCase());
}
function Ot(e) {
  return JSON.parse(JSON.stringify(e));
}
function ut(e) {
  return Array.isArray(e) ? e : [e];
}
function Ee(e, t = "path") {
  if (typeof e != "string" || e.trim() === "")
    throw new $e(
      t,
      "Invalid Blueprint v2 path: must not be empty."
    );
  const o = e.startsWith("site:"), n = o ? e.slice(5) : e;
  if (!o && n === "/wordpress")
    return "/wordpress";
  const l = !o && n.startsWith("/wordpress/") ? n : G("/wordpress", n), s = ps(l, "/wordpress");
  if (!s)
    throw new $e(
      t,
      `Invalid Blueprint v2 path "${e}": must stay within the target WordPress root.`
    );
  return s;
}
function Ar(e) {
  try {
    const t = new URL(e);
    return t.protocol === "http:" || t.protocol === "https:";
  } catch {
    return !1;
  }
}
function rs(e) {
  return e.startsWith("site:");
}
function er(e) {
  return (e.startsWith("./") || e.startsWith("/")) && !ts(
    rr(e)
  );
}
function rr(e) {
  return e.replace(/^\.?\//, "");
}
function ts(e) {
  return (e.startsWith("site:") ? e.slice(5) : e).replace(/\\/g, "/").split("/").includes("..");
}
function fn(e, t) {
  const { slug: o, version: n } = cn(e);
  return n && n !== "latest" ? {
    resource: "url",
    url: `https://downloads.wordpress.org/${t === "plugins" ? "plugin" : "theme"}/${o}.${n}.zip`
  } : {
    resource: t === "plugins" ? "wordpress.org/plugins" : "wordpress.org/themes",
    slug: o
  };
}
function cn(e) {
  const t = e.lastIndexOf("@");
  if (t === -1)
    return { slug: e };
  const o = e.slice(t + 1);
  return dn(o) ? {
    slug: e.slice(0, t),
    version: o
  } : { slug: e };
}
function dn(e) {
  return e === "latest" || /^\d+\.\d+(?:\.\d+)?$/.test(e);
}
function xe(e) {
  return e && typeof e == "object" && typeof e.filename == "string" && typeof e.content == "string";
}
function tr(e) {
  return e && typeof e == "object" && typeof e.directoryName == "string" && e.files && typeof e.files == "object";
}
function sr(e) {
  return e && typeof e == "object" && typeof e.gitRepository == "string";
}
function ft(e) {
  const t = {};
  for (const [o, n] of Object.entries(e)) {
    const l = typeof n == "string" ? n : ft(n.files);
    Object.defineProperty(t, o, {
      value: l,
      enumerable: !0,
      configurable: !0,
      writable: !0
    });
  }
  return t;
}
class mn extends Error {
  constructor(t, o, n) {
    super(t, n), this.name = "BlueprintFetchError", this.url = o;
  }
}
async function Nn(e, t = {}) {
  let o;
  try {
    const l = await (t.fetch || fetch)(e, {
      credentials: "omit"
    });
    if (!l.ok)
      throw new Error(`Failed to fetch blueprint from ${e}`);
    o = await l.arrayBuffer();
  } catch (n) {
    throw new mn(
      `Blueprint file could not be resolved from ${e}: ${n instanceof Error ? n.message : String(n)}`,
      e,
      { cause: n }
    );
  }
  try {
    const n = new TextDecoder().decode(o);
    return JSON.parse(n), new ys([
      new hs({
        "blueprint.json": n
      }),
      new gs({
        baseUrl: e,
        corsProxy: t.corsProxy
      })
    ]);
  } catch (n) {
    if (await gn(o))
      return hn(o);
    throw new Error(
      `Blueprint file at ${e} is neither a valid JSON nor a ZIP file.`,
      { cause: n }
    );
  }
}
function yn(e) {
  const t = e.map((n) => ls(n));
  if (t.some(
    (n) => Le(n) === "blueprint.json" && Pr(n) === ""
  ))
    return "blueprint.json";
  const o = /* @__PURE__ */ new Set();
  for (const n of t) {
    const l = n.split("/")[0];
    l && l !== Le(n) && l !== "__MACOSX" && o.add(l);
  }
  if (o.size > 1)
    throw new Error(
      "ZIP contains multiple top-level directories. Bundle ZIPs must contain blueprint.json at the root or inside a single top-level directory."
    );
  if (o.size === 1) {
    const l = `${[...o][0]}/blueprint.json`;
    if (t.includes(l))
      return l;
  }
  throw new Error(
    "ZIP does not contain a blueprint.json. Place blueprint.json at the ZIP root or inside a single top-level directory."
  );
}
async function hn(e) {
  const t = _s.fromArrayBuffer(e), o = await t.getAllFilePaths(), n = yn(o), l = Pr(n);
  return l === "" ? t : new ws(l, t);
}
async function gn(e) {
  if (e.byteLength < 4)
    return !1;
  const t = new Uint8Array(e, 0, 4);
  return t[0] === 80 && t[1] === 75 && t[2] === 3 && t[3] === 4;
}
async function xn(e, t = {}) {
  const o = await $r.create(e);
  if (o.getVersion() === 1) {
    const n = await st(
      e
    );
    return {
      wpVersion: n.versions.wp,
      phpVersion: n.versions.php,
      intl: n.features.intl,
      networking: n.features.networking,
      extraLibraries: n.extraLibraries,
      /*
       * Constants don't matter so much for temporary sites so let's
       * use an empty object here. We can't easily figure out which
       * additional constants were applied via playground.defineConstant()
       * at this stage anyway.
       *
       * This property is only relevant for stored sites to ensure they're
       * consistently applied across page reloads.
       */
      constants: {}
    };
  }
  return Vt(
    o.getDeclaration(),
    t.siteMode
  );
}
async function Fn(e, t = {}) {
  const o = typeof e == "string", n = await Tt(e);
  if (bn(n))
    return _n(
      o ? n : e,
      n,
      t
    );
  if (o)
    throw new Error(
      "Raw JSON input is only supported for Blueprint v2 declarations."
    );
  return wn(e, n, t);
}
async function _n(e, t, o) {
  const n = await ko(t, {
    progress: o.progress,
    streamBundledFile: Rr(e) ? (...l) => e.read(...l) : void 0,
    siteMode: o.siteMode,
    onBlueprintValidated: o.onBlueprintValidated
  });
  return {
    version: 2,
    declaration: t,
    compiled: n,
    run: n.run
  };
}
async function wn(e, t, o) {
  const n = Rr(e) ? e : t, l = await st(n, {
    ...o,
    onBlueprintValidated: o.onBlueprintValidated
  });
  return {
    version: 1,
    declaration: t,
    compiled: l,
    run: l.run
  };
}
function bn(e) {
  return e.version === 2;
}
function Cn() {
}
export {
  mn as BlueprintFetchError,
  As as BlueprintFilesystemRequiredError,
  $r as BlueprintReflection,
  Ji as BlueprintStepExecutionError,
  Dt as InvalidBlueprintError,
  xr as ResourceDownloadError,
  At as activatePlugin,
  jt as activateTheme,
  qn as assertBlueprintV2WordPressVersionCompatibility,
  et as assertWpCli,
  st as compileBlueprint,
  Fn as compileBlueprintForExecution,
  st as compileBlueprintV1,
  ko as compileBlueprintV2,
  pi as cp,
  Ao as createBlueprintV2ExecutionPlan,
  Tr as defaultWpCliPath,
  Lt as defaultWpCliResource,
  xt as defineSiteUrl,
  Kr as defineWpConfigConsts,
  ai as enableMultisite,
  Pi as exportWXR,
  Zi as getBlueprintDeclaration,
  Vr as getLegacyPlaygroundRuntimeWpContentPaths,
  Ft as importThemeStarterContent,
  gi as importWordPressFiles,
  di as importWxr,
  $i as installPlugin,
  Ti as installTheme,
  Rr as isBlueprintBundle,
  Ki as isStepDefinition,
  Ri as login,
  ui as mkdir,
  li as mv,
  ti as request,
  Si as resetData,
  Ln as resolveBlueprintV2WordPressSource,
  Nn as resolveRemoteBlueprint,
  xn as resolveRuntimeConfiguration,
  Mr as rm,
  fi as rmdir,
  An as runBlueprintSteps,
  An as runBlueprintV1Steps,
  Xs as runPHP,
  Ks as runPHPWithOptions,
  ri as runSql,
  Ai as runWpInstallationWizard,
  Cn as setPluginProxyURL,
  xi as setSiteLanguage,
  qt as setSiteOptions,
  Ct as unzip,
  ii as updateUserMeta,
  Bt as validateBlueprint,
  jn as validateBlueprintDeclaration,
  Nt as wpCLI,
  rt as writeFile,
  ci as writeFiles,
  ji as zipWpContent
};
//# sourceMappingURL=index.js.map
