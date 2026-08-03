import { readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";

const distDirectory = "dist";
const forbiddenFilenames = new Set([".dev.vars"]);
const removedFiles = [];

function removeForbiddenFiles(directory) {
  let entries;

  try {
    entries = readdirSync(directory);
  } catch (error) {
    if (error?.code === "ENOENT") {
      return;
    }

    throw error;
  }

  for (const entry of entries) {
    const path = join(directory, entry);
    const stat = statSync(path);

    if (stat.isDirectory()) {
      removeForbiddenFiles(path);
      continue;
    }

    if (forbiddenFilenames.has(entry)) {
      rmSync(path);
      removedFiles.push(path);
    }
  }
}

removeForbiddenFiles(distDirectory);

if (removedFiles.length > 0) {
  console.log(
    `Removed local secret files from build output: ${removedFiles.join(", ")}`,
  );
}
