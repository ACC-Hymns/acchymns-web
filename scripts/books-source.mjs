// Hymnal content lives in https://github.com/ACC-Hymns/books
// (book folders at the repository root, not under public/books).

import fs from "node:fs";
import path from "node:path";

const BOOKS_REPO_BASE = "https://raw.githubusercontent.com/ACC-Hymns/books/refs/heads/main";

function resolveBooksDir() {
    const candidates = [process.env.BOOKS_DIR, path.resolve("books"), path.resolve("..", "books")].filter(Boolean);

    for (const dir of candidates) {
        if (fs.existsSync(path.join(dir, "ZH", "summary.json"))) {
            return dir;
        }
    }

    return null;
}

async function readBookText(book, relative_path) {
    const dir = resolveBooksDir();
    if (dir) {
        return fs.readFileSync(path.join(dir, book, relative_path), "utf-8");
    }

    const url = `${BOOKS_REPO_BASE}/${book}/${relative_path}`;
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Failed to read ${url}: ${response.status}`);
    }
    return response.text();
}

export { BOOKS_REPO_BASE, resolveBooksDir, readBookText };
