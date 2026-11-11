"use strict";Object.defineProperty(exports,Symbol.toStringTag,{value:"Module"});const l=require("@php-wasm/util"),s="5.2.3",P=`https://files.phpmyadmin.net/phpMyAdmin/${s}/phpMyAdmin-${s}-english.zip`,e="/tools/phpmyadmin",h=l.joinPaths(e,"config.inc.php"),A="/phpmyadmin",u="/index.php?route=/database/structure&db=wordpress",M={urlPrefix:A,fsPath:e};async function c(){return[{step:"unzip",zipFile:{resource:"url",url:P},extractToPath:"/tmp"},{step:"mkdir",path:e},{step:"mv",fromPath:`/tmp/phpMyAdmin-${s}-english`,toPath:e},{step:"writeFile",path:`${e}/libraries/classes/Dbal/DbiMysqli.php`,data:(await Promise.resolve().then(()=>require("./DbiMysqli-B38TcdRZ.cjs"))).default},{step:"writeFile",path:h,data:(await Promise.resolve().then(()=>require("./config.inc-BPj6j876.cjs"))).default}]}async function _(i){const a=await i.runStream({code:`<?php
$wp_env = require '/internal/shared/wp-env.php';
if ($wp_env['db']['type'] !== 'sqlite') {
	throw new RuntimeException('The site does not use SQLite.');
}
echo $wp_env['db']['path'];
`}),[t,r,n]=await Promise.all([a.stdoutText,a.stderrText,a.exitCode]);if(n!==0)throw new Error(r||"Could not read the SQLite database path.");if(t==="")throw new Error("The SQLite database path is invalid.");return t}async function m(i,a){const t=await i.runStream({code:`<?php
$stat = stat(getenv('DATABASE_PATH'));
if ($stat === false) {
	throw new RuntimeException('Could not stat the database.');
}
echo $stat['size'];
`,env:{DATABASE_PATH:a}}),[r,n,d]=await Promise.all([t.stdoutText,t.stderrText,t.exitCode]);if(d!==0)throw new Error(n||"Could not stat the database.");const p=r.trim(),o=Number(p);if(p===""||!Number.isSafeInteger(o)||o<0)throw new Error("Database stat returned an invalid size.");return o}exports.PHPMYADMIN_CONFIG_PATH=h;exports.PHPMYADMIN_DOWNLOAD_URL=P;exports.PHPMYADMIN_ENTRY_PATH=u;exports.PHPMYADMIN_INSTALL_PATH=e;exports.PHPMYADMIN_PATH_ALIAS=M;exports.PHPMYADMIN_URL_PATH=A;exports.PHPMYADMIN_VERSION=s;exports.getPhpMyAdminInstallSteps=c;exports.getSqliteDatabasePath=_;exports.getSqliteDatabaseSize=m;
//# sourceMappingURL=index.cjs.map
