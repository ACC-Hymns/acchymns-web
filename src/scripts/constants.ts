import { Capacitor } from "@capacitor/core";

const prepackaged_books = ["ZH", "GH", "JH"];

// Hymnals are published from https://github.com/ACC-Hymns/books (main).
const books_repo_base = "https://raw.githubusercontent.com/ACC-Hymns/books/refs/heads/main";

function book_repo_url(book_name: string, file_path = ""): string {
    const base = `${books_repo_base}/${book_name}`;
    return file_path ? `${base}/${file_path}` : base;
}

// Native builds stage ZH, GH, and JH into the app bundle. The website
// reads those same hymnals from the books repo.
const prepackaged_book_urls: string[] = prepackaged_books.map(book_name => {
    if (Capacitor.getPlatform() === "web") {
        return book_repo_url(book_name);
    }
    return import.meta.env.BASE_URL + "books/" + book_name;
});

const public_references = {
    HG: book_repo_url("HG"),
    CH: book_repo_url("CH"),
    HZ: book_repo_url("HZ"),
    HSZ: book_repo_url("HSZ"),
    ZG: book_repo_url("ZG"),
    XC: book_repo_url("XC"),
    ZGE: book_repo_url("ZGE"),
    ZHJ: book_repo_url("ZHJ"),
    ZHSP: book_repo_url("ZHSP"),
    ZHG: book_repo_url("ZHG"),
    BS: book_repo_url("BS"),
    LDH: book_repo_url("LDH"),
    ES: book_repo_url("ES"),
    MO: book_repo_url("MO"),
    ZHH: book_repo_url("ZHH"),
    ZHR: book_repo_url("ZHR"),
    ZHU: book_repo_url("ZHU"),
    HS: book_repo_url("HS"),
    PC: book_repo_url("PC"),
} as const;

const known_references = {
    ...public_references,
    ARF: book_repo_url("ARF"),
    ARFR: book_repo_url("ARFR"),
} as const;

export { prepackaged_books, prepackaged_book_urls, public_references, books_repo_base, book_repo_url, known_references };
