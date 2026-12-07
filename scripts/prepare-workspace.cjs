const { copyFileSync } = require("node:fs");
const { resolve } = require("node:path");

copyFileSync(
  resolve(__dirname, "../node_modules/write-excel-file/bundle/write-excel-file.min.js"),
  resolve(__dirname, "../public/workspace-xlsx.js"),
);
