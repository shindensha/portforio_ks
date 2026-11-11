import { joinPaths as d } from "@php-wasm/util";
const o = "5.2.3", l = `https://files.phpmyadmin.net/phpMyAdmin/${o}/phpMyAdmin-${o}-english.zip`, a = "/tools/phpmyadmin", u = d(
  a,
  "config.inc.php"
), c = "/phpmyadmin", m = "/index.php?route=/database/structure&db=wordpress", A = {
  urlPrefix: c,
  fsPath: a
};
async function w() {
  return [
    {
      step: "unzip",
      zipFile: {
        resource: "url",
        url: l
      },
      extractToPath: "/tmp"
    },
    {
      step: "mkdir",
      path: a
    },
    {
      step: "mv",
      fromPath: `/tmp/phpMyAdmin-${o}-english`,
      toPath: a
    },
    {
      step: "writeFile",
      path: `${a}/libraries/classes/Dbal/DbiMysqli.php`,
      /* @ts-ignore */
      data: (await import("./DbiMysqli-xDyCceKO.js")).default
    },
    {
      step: "writeFile",
      path: u,
      /* @ts-ignore */
      data: (await import("./config.inc-Bc6yvduk.js")).default
    }
  ];
}
async function f(s) {
  const e = await s.runStream({
    code: `<?php
$wp_env = require '/internal/shared/wp-env.php';
if ($wp_env['db']['type'] !== 'sqlite') {
	throw new RuntimeException('The site does not use SQLite.');
}
echo $wp_env['db']['path'];
`
  }), [t, i, r] = await Promise.all([
    e.stdoutText,
    e.stderrText,
    e.exitCode
  ]);
  if (r !== 0)
    throw new Error(i || "Could not read the SQLite database path.");
  if (t === "")
    throw new Error("The SQLite database path is invalid.");
  return t;
}
async function M(s, e) {
  const t = await s.runStream({
    code: `<?php
$stat = stat(getenv('DATABASE_PATH'));
if ($stat === false) {
	throw new RuntimeException('Could not stat the database.');
}
echo $stat['size'];
`,
    env: {
      DATABASE_PATH: e
    }
  }), [i, r, h] = await Promise.all([
    t.stdoutText,
    t.stderrText,
    t.exitCode
  ]);
  if (h !== 0)
    throw new Error(r || "Could not stat the database.");
  const p = i.trim(), n = Number(p);
  if (p === "" || !Number.isSafeInteger(n) || n < 0)
    throw new Error("Database stat returned an invalid size.");
  return n;
}
export {
  u as PHPMYADMIN_CONFIG_PATH,
  l as PHPMYADMIN_DOWNLOAD_URL,
  m as PHPMYADMIN_ENTRY_PATH,
  a as PHPMYADMIN_INSTALL_PATH,
  A as PHPMYADMIN_PATH_ALIAS,
  c as PHPMYADMIN_URL_PATH,
  o as PHPMYADMIN_VERSION,
  w as getPhpMyAdminInstallSteps,
  f as getSqliteDatabasePath,
  M as getSqliteDatabaseSize
};
//# sourceMappingURL=index.js.map
