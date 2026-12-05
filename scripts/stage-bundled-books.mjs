// Copy the hymnals that ship inside the iOS and Android apps
// out of ACC-Hymns/books. The web app loads every hymnal from that
// repo at runtime and does not need this copy.

import fs from "node:fs";
import path from "node:path";
import { resolveBooksDir } from "./books-source.mjs";

const bundled_books = ["ZH", "GH", "JH"];
const source = resolveBooksDir();

if (!source) {
    console.error("Could not find the ACC-Hymns/books checkout. Set BOOKS_DIR, or clone the repo to ./books or ../books.");
    process.exit(1);
}

const dest_root = path.resolve("public/books");
fs.mkdirSync(dest_root, { recursive: true });

for (const book of bundled_books) {
    const from = path.join(source, book);
    const to = path.join(dest_root, book);
    if (!fs.existsSync(path.join(from, "summary.json"))) {
        console.error(`Missing ${book} in ${source}`);
        process.exit(1);
    }
    fs.rmSync(to, { recursive: true, force: true });
    fs.cpSync(from, to, { recursive: true });
    console.log(`Staged ${book} from ${source}`);
}
