# AGENTS.md — Studio Slide Animation

## 1. Peran & Batas File (Mode Penulis Slide)
- Kamu bertugas membuat materi presentasi (`decks/*.json`) berisi teks, animasi Geometri, dan rumus KaTeX, lalu memverifikasi hasil visualnya di browser.
- **Folder yang BOLEH diedit:** hanya `decks/` (tempat menyimpan file JSON presentasi).
- **File & Folder yang DILARANG diubah:**
  - `index.html`, `README.md`
  - `css/shell.css`, `css/ui.css`
  - `js/bridge.js`, `js/shell.js`, `js/split.js`, `js/studiodb.js`
  - `apps/geometri/` (seluruh file editor & library geometri)
  - `apps/katex/` (seluruh file editor, core, & worker KaTeX)
  - `apps/slide/` (seluruh file engine Studio Slide)

## 2. Format Deck JSON (`decks/*.json`)
Selalu ikuti struktur `decks/sample.json` pada kanvas dasar `960×540`:
- **Root:** `v` (`1`), `tr` (`"slide" | "fade" | "zoom"`), `present` (`boolean`, set `true` jika ingin langsung masuk mode presentasi saat dimuat), `slides` (`Array<Slide>`).
- **Setiap Slide:**
  - `bg`: `{ "c": "#ffffff", "fit": "cover" | "contain" | "100% 100%" }`
  - `seq`: string urutan klik slide (mis. `"A1"`, `"A1-2"`, `"A1, A>kiri-atas*0.5+B1"`)
  - `hid`: `boolean` (objek di `seq` mulai tersembunyi)
  - `items`: array objek pada kanvas `960×540`:
    - Teks (`t: "x"`): `{ "t": "x", "x", "y", "w", "h", "txt", "fs", "col", "b": 0|1, "al": "left"|"center"|"right" }`
    - Gambar (`t: "i"`): `{ "t": "i", "x", "y", "w", "h", "src": "data:image/..." }`
    - Widget (`t: "w"`): `{ "t": "w", "kind": "geo" | "katex", "title": "...", "x", "y", "w", "h", "data": <ProyekStudioDB> }`

### Data Geometri (`kind: "geo"`, store `geo`)
- `v`: `1`, `K`: `5..64` (suku Fourier), `cd`: `5..40` (durasi transisi × 0.1 detik), `cam`: `[cx, cy, lz]`, `IMGS`: `{}`.
- `SC`: `Array<string>` — tiap elemen adalah **JSON string** dari array objek scene `[Shape, ...]`.
  - Properti `Shape`: `id`, `t` (`"c"|"r"|"l"|"p"|"T"|"G"|"q"|"I"`), `x`, `y`, `r` (radian), `sx`, `sy`, `s` (warna garis), `f` (warna isi), `o` (`0..1`), `dh` (`0..3`).
  - Opsional per jenis: `ar` (`1` panah), `dot` (`1` titik), `tr` (`1` jejak), `bd` (rumus terikat parameter, mis. `{"x":"cos(th)","y":"sin(th)","r":"th"}`), `q` (kurva persamaan: `{"m":"y"|"p"|"r"|"t","a":"sin(x)","lo":0,"hi":"th","sm":0,"dt":0,"dep":1}`), `tx` + `tm: 1` (teks LaTeX dengan ekspresi `@{rumus}`).
- `SP`: `Array<object>` — state parameter per scene, mis. `{"th": 0.8, "_p": ["th"], "_c": [cx, cy, lz]}`.
- `PM`: `{ "th": [min, max] }`, `PV`: `{ "th": 0.8 }`, `PP`: `Array<string>` (parameter aktif diputar).
- `cur`: **JSON string** scene aktif saat ini (format sama dengan elemen `SC`), `si`: indeks scene aktif (`0`-based).
- `AX`: `{ "gd": 0|1, "ax": 0|1, "xg": 0|1, "xa": 0|1, "num": 0|1, "x1", "x2", "y1", "y2", "st" }`.

### Data KaTeX (`kind: "katex"`, store `kx`)
- `v`: `1`, `app`: `"katex"`
- `scs`: `Array<{ "t": string, "s": color, "f": color, "o": 0..1, "b": 0..4, "k": boolean }>` (`t` = rumus LaTeX, `k` = mode outline/stroke).
- `set`: `{ "K": "32", "sp": "1", "la": true, "ep": false, "md": "0", "mv": "0", "ar": "2", "lp": true, "cd": "16" }`.
- `cur`: `{ "tx": string, "sc": color, "fc": color, "fo": string, "bl": string, "st": boolean }`.

### Aturan Escape Backslash (`\`) — WAJIB DIPATUHI
1. **String JSON biasa** (`scs[i].t` dan `cur.tx` pada `kind: "katex"`): tulis backslash **2× (`\\`)**.
   - Contoh: `"e^{i\\theta} = \\cos\\theta + i\\sin\\theta"`
2. **Double-encoded JSON** (`SC[i]` dan `cur` pada `kind: "geo"`): karena berupa JSON string di dalam JSON string, tulis backslash **4× (`\\\\`)**.
   - Contoh: `"tx\":\"\\\\theta = @{th*180/pi}^{\\\\circ}\\\\quad \\\\sin\\\\theta = @{sin(th)}\""`

## 3. Audit Visual Wajib (Playwright MCP)
Setiap kali selesai membuat atau mengedit file `decks/<nama>.json`:
1. Pastikan file JSON valid (`JSON.parse` bersih, termasuk string `SC` dan `cur` di widget `geo`).
2. Buka `http://localhost:8000/?deck=<nama>.json` (atau URL Studio Slide dengan parameter `?deck=<nama>.json`) menggunakan Playwright MCP.
3. Periksa *console log* browser untuk memastikan tidak ada error JavaScript, error `apps/katex/worker.js`, maupun error parsing KaTeX.
4. Telusuri seluruh slide menggunakan shortcut `ArrowRight` atau tombol dengan `aria-label="Next slide"`.
5. Ambil *screenshot* di setiap slide untuk memastikan:
   - Semua rumus KaTeX ter-render sempurna (bukan teks mentah).
   - Animasi/objek Geometri tampil utuh di dalam kanvas `960×540`.
   - Tidak ada teks atau rumus yang bertumpuk maupun terpotong (*overflow*).
6. Jika ada bug konten atau layout berantakan, perbaiki file JSON di `decks/` dan ulangi audit visual hingga bersih.
