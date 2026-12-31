const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const app = document.querySelector("#app");
let user = null, profile = null, books = [], favs = new Set();

// ---------- Bantuan ----------
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const isAdmin = () => profile?.role === "admin";
function toast(message) {
  const t = document.querySelector("#toast");
  t.textContent = message; t.style.display = "block";
  clearTimeout(t.timer); t.timer = setTimeout(() => t.style.display = "none", 4000);
}
// Ambil data; lempar error bila gagal
async function get(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
const cover = (b) => b.cover_url
  ? `<img class="cover" src="${esc(b.cover_url)}" alt="Cover ${esc(b.title)}">`
  : `<div class="cover">${esc(b.title)}</div>`;
const fileButtons = (b) => b.pdf_url ? `
  <button class="btn" data-act="read" data-id="${b.id}">Baca</button>
  <button class="btn alt" data-act="download" data-id="${b.id}">Unduh</button>` : "<em>PDF belum ada</em>";
const card = (b) => `<article class="card">${cover(b)}
  <h3>${esc(b.title)}</h3><p>${esc(b.author)}<br><small>${esc(b.category)}, ${b.published_year}</small></p>
  <div class="row"><a class="btn alt" href="#book/${b.id}">Detail</a>${fileButtons(b)}
  <button class="btn alt" data-act="fav" data-id="${b.id}">${favs.has(b.id) ? "♥ Hapus favorit" : "♡ Favorit"}</button></div></article>`;
const grid = (list, empty = "Belum ada buku.") => list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<p>${empty}</p>`;

// ---------- Halaman ----------
const pages = {
  async home() {
    const popular = await get(db.rpc("popular_books"));
    app.innerHTML = `<section class="hero"><h1>Temukan Ilmu Tanpa Batas</h1>
      <p>Cari, baca, dan unduh koleksi buku dari mana saja.</p>
      <form id="heroSearch" class="row"><input name="q" placeholder="Cari judul atau penulis"><button class="btn">Cari buku</button></form></section>
      <h2>Buku terbaru</h2>${grid(books.slice(0, 4))}
      <h2>Buku populer</h2>${grid(popular, "Belum ada buku yang dibaca.")}`;
    document.querySelector("#heroSearch").onsubmit = (e) => {
      e.preventDefault();
      location.hash = "books/" + encodeURIComponent(e.target.q.value);
    };
  },
  async books(q = "") {
    const cats = [...new Set(books.map(b => b.category))].sort();
    app.innerHTML = `<h1>Koleksi buku</h1><div class="row">
      <input id="q" placeholder="Cari judul atau penulis" value="${esc(decodeURIComponent(q))}">
      <select id="cat"><option value="">Semua kategori</option>${cats.map(c => `<option>${esc(c)}</option>`).join("")}</select></div><br><div id="list"></div>`;
    const search = document.querySelector("#q"), cat = document.querySelector("#cat");
    const filter = () => {
      const term = search.value.toLowerCase();
      const found = books.filter(b => (b.title + " " + b.author).toLowerCase().includes(term) && (!cat.value || b.category === cat.value));
      document.querySelector("#list").innerHTML = grid(found, "Tidak ada buku yang cocok.");
    };
    search.oninput = cat.onchange = filter;
    filter();
  },
  async book(id) {
    const b = books.find(x => x.id === id);
    if (!b) return app.innerHTML = "<p>Buku tidak ditemukan.</p>";
    app.innerHTML = `<div class="detail"><div>${cover(b)}</div><div><h1>${esc(b.title)}</h1>
      <p>Oleh ${esc(b.author)}<br>Kategori: ${esc(b.category)}<br>Tahun terbit: ${b.published_year}</p>
      <p>${esc(b.description)}</p><div class="row">${fileButtons(b)}
      <button class="btn alt" data-act="fav" data-id="${b.id}">${favs.has(b.id) ? "♥ Hapus favorit" : "♡ Favorit"}</button>
      <a href="#books">Kembali ke koleksi</a></div></div></div>`;
  },
  async about() {
    app.innerHTML = `<div class="box"><h1>Tentang</h1><p>Pustaka Digital adalah perpustakaan daring. Koleksi dapat dilihat siapa saja. Untuk membaca, mengunduh, dan menyimpan favorit, masuk dengan akun Anda.</p></div>`;
  },
  async login() {
    app.innerHTML = `<form class="box" id="auth"><h1>Masuk atau daftar</h1>
      <input name="name" placeholder="Nama lengkap (untuk daftar)">
      <input name="email" type="email" placeholder="Email" required>
      <input name="password" type="password" placeholder="Kata sandi (min. 6 karakter)" minlength="6" required>
      <button class="btn" value="in">Masuk</button><button class="btn alt" value="up">Daftar akun</button></form>`;
    document.querySelector("#auth").onsubmit = async (e) => {
      e.preventDefault();
      const { name, email, password } = Object.fromEntries(new FormData(e.target));
      const register = e.submitter.value === "up";
      if (register && !name.trim()) return toast("Isi nama lengkap untuk mendaftar.");
      const { data, error } = register
        ? await db.auth.signUp({ email, password, options: { data: { full_name: name.trim() }, emailRedirectTo: location.href.split("#")[0] } })
        : await db.auth.signInWithPassword({ email, password });
      if (error) return toast(error.message);
      if (!data.session) return toast("Cek email Anda untuk konfirmasi, lalu masuk.");
      await loadUser(data.session);
      location.hash = isAdmin() ? "admin" : "user";
    };
  },
  async user() {
    if (!user) return location.hash = "login";
    const history = await get(db.from("reading_history").select("read_at, books(*)").order("read_at", { ascending: false }));
    app.innerHTML = `<h1>Dashboard saya</h1>
      <form id="profile" class="row"><input name="name" value="${esc(profile.full_name)}" aria-label="Nama" required><button class="btn">Simpan nama</button></form>
      <p>Email: ${esc(profile.email)}<br>Peran: ${esc(profile.role)}</p>
      <h2>Buku favorit</h2>${grid(books.filter(b => favs.has(b.id)), "Belum ada favorit.")}
      <h2>Pernah dibaca</h2><ul>${history.map(h => `<li><a href="#book/${h.books.id}">${esc(h.books.title)}</a>, ${new Date(h.read_at).toLocaleString("id-ID")}</li>`).join("") || "<li>Belum ada riwayat.</li>"}</ul>
      <h2>Buku yang bisa diunduh</h2>${grid(books.filter(b => b.pdf_url))}`;
    document.querySelector("#profile").onsubmit = async (e) => {
      e.preventDefault();
      const full_name = e.target.name.value.trim();
      const { error } = await db.from("profiles").update({ full_name }).eq("id", user.id);
      if (!error) profile.full_name = full_name;
      toast(error ? error.message : "Nama disimpan.");
    };
  },
  async admin() {
    if (!isAdmin()) return location.hash = user ? "user" : "login";
    const { count, error } = await db.from("profiles").select("*", { count: "exact", head: true });
    if (error) throw error;
    const field = (name, label, type = "text", extra = "required") => `<label>${label}<input name="${name}" type="${type}" ${extra}></label>`;
    app.innerHTML = `<h1>Dashboard admin</h1>
      <div class="stats"><div>Jumlah buku: <b>${books.length}</b></div><div>Jumlah pengguna: <b>${count}</b></div></div>
      <form id="bookForm" class="box"><h2 id="formTitle">Tambah buku</h2><input type="hidden" name="id">
        ${field("title", "Judul")}${field("author", "Penulis")}${field("category", "Kategori")}
        ${field("published_year", "Tahun terbit", "number", 'required min="1000" max="2100"')}
        <label>Deskripsi<textarea name="description" rows="4"></textarea></label>
        ${field("cover", "Cover (JPG/PNG/WebP, maks. 2 MB)", "file", 'accept="image/jpeg,image/png,image/webp"')}
        ${field("pdf", "File PDF (maks. 20 MB)", "file", 'accept="application/pdf"')}
        <button class="btn">Simpan buku</button><button type="reset" class="btn alt">Batal / kosongkan</button></form>
      <h2>Koleksi</h2><div class="table"><table><tr><th>Judul</th><th>Penulis</th><th>Aksi</th></tr>
      ${books.map(b => `<tr><td>${esc(b.title)}</td><td>${esc(b.author)}</td><td class="row">
        <button class="btn alt" data-act="edit" data-id="${b.id}">Edit</button>
        <button class="btn red" data-act="delete" data-id="${b.id}">Hapus</button></td></tr>`).join("")}</table></div>`;
    const form = document.querySelector("#bookForm");
    form.onreset = () => { form.elements.id.value = ""; document.querySelector("#formTitle").textContent = "Tambah buku"; };
    form.onsubmit = saveBook;
  }
};

// ---------- Admin: simpan & hapus ----------
async function upload(bucket, file) {
  const path = `${crypto.randomUUID()}.${file.name.split(".").pop().toLowerCase()}`;
  await get(db.storage.from(bucket).upload(path, file));
  return path;
}
const coverPath = (url) => url?.split("/object/public/covers/")[1];
async function removeFile(bucket, path) {
  if (path && !path.startsWith("http")) await db.storage.from(bucket).remove([path]);
}
async function saveBook(e) {
  e.preventDefault();
  const form = e.target, f = form.elements, button = e.submitter;
  const old = books.find(b => b.id === f.id.value);
  const data = { title: f.title.value.trim(), author: f.author.value.trim(), category: f.category.value.trim(),
    published_year: Number(f.published_year.value), description: f.description.value.trim() };
  let newCover, newPdf;
  button.disabled = true;
  try {
    if (f.cover.files[0]) {
      newCover = await upload("covers", f.cover.files[0]);
      data.cover_url = db.storage.from("covers").getPublicUrl(newCover).data.publicUrl;
    }
    if (f.pdf.files[0]) data.pdf_url = newPdf = await upload("pdfs", f.pdf.files[0]);
    await get(old ? db.from("books").update(data).eq("id", old.id).select().single() : db.from("books").insert(data));
    if (newCover) await removeFile("covers", coverPath(old?.cover_url));
    if (newPdf) await removeFile("pdfs", old?.pdf_url);
    toast("Buku disimpan.");
    await render();
  } catch (err) {
    await removeFile("covers", newCover);
    await removeFile("pdfs", newPdf);
    toast(err.message);
    button.disabled = false;
  }
}

// ---------- Semua tombol buku ----------
app.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-act]");
  if (!button) return;
  const { act, id } = button.dataset;
  const b = books.find(x => x.id === id) || (await db.from("books").select().eq("id", id).single()).data;
  if (!b) return toast("Buku tidak ditemukan.");
  if (!user) { toast("Silakan masuk dahulu."); return location.hash = "login"; }
  // Tab dibuka sebelum proses async agar tidak diblokir browser
  const tab = act === "read" ? window.open("", "_blank") : null;
  try {
    if (act === "fav") {
      await get(favs.has(id)
        ? db.from("favorites").delete().eq("user_id", user.id).eq("book_id", id)
        : db.from("favorites").insert({ user_id: user.id, book_id: id }));
      favs.has(id) ? favs.delete(id) : favs.add(id);
      await render();
    }
    if (act === "read" || act === "download") {
      let url = b.pdf_url;
      if (!url.startsWith("http")) {
        const options = act === "download" ? { download: b.title + ".pdf" } : undefined;
        url = (await get(db.storage.from("pdfs").createSignedUrl(url, 3600, options))).signedUrl;
      }
      if (act === "read") {
        if (tab) tab.location = url; else location.href = url;
        await get(db.from("reading_history").upsert(
          { user_id: user.id, book_id: id, read_at: new Date().toISOString() }, { onConflict: "user_id,book_id" }));
      } else {
        const a = document.createElement("a");
        a.href = url; a.download = b.title + ".pdf"; a.target = "_blank";
        document.body.append(a); a.click(); a.remove();
      }
    }
    if (act === "edit") {
      const f = document.querySelector("#bookForm").elements;
      for (const key of ["id", "title", "author", "category", "published_year", "description"]) f[key].value = b[key] ?? "";
      f.cover.value = f.pdf.value = "";
      document.querySelector("#formTitle").textContent = "Edit buku";
      document.querySelector("#bookForm").scrollIntoView();
    }
    if (act === "delete" && confirm(`Hapus "${b.title}"?`)) {
      await get(db.from("books").delete().eq("id", id).select().single());
      await removeFile("covers", coverPath(b.cover_url));
      await removeFile("pdfs", b.pdf_url);
      toast("Buku dihapus.");
      await render();
    }
  } catch (err) { tab?.close(); toast(err.message); }
});

// ---------- Sesi, menu, dan router ----------
async function loadUser(session) {
  user = session?.user ?? null; profile = null; favs = new Set();
  if (!user) return;
  profile = await get(db.from("profiles").select().eq("id", user.id).single());
  favs = new Set((await get(db.from("favorites").select("book_id"))).map(f => f.book_id));
}
function renderMenu() {
  document.querySelector("#menu").innerHTML = `<a href="#home">Beranda</a><a href="#books">Koleksi Buku</a><a href="#about">Tentang</a>` +
    (user ? `<a href="#user">Dashboard</a>${isAdmin() ? '<a href="#admin">Admin</a>' : ""}<button class="btn" id="logout">Logout</button>`
          : `<a class="btn" href="#login">Login</a>`);
  const out = document.querySelector("#logout");
  if (out) out.onclick = async () => {
    const { error } = await db.auth.signOut();
    if (error) return toast(error.message);
    await loadUser(null); location.hash = "home"; render();
  };
}
async function render() {
  const [route, param] = location.hash.slice(1).split("/");
  renderMenu();
  try {
    books = await get(db.from("books").select().order("created_at", { ascending: false }));
    await (pages[route] || pages.home)(param);
  } catch (err) {
    app.innerHTML = `<p>Gagal memuat: ${esc(err.message)}. Periksa config.js dan pastikan database.sql sudah dijalankan.</p>`;
  }
}
window.addEventListener("hashchange", render);
(async () => {
  try { await loadUser((await db.auth.getSession()).data.session); }
  catch (err) { toast(err.message); }
  render();
})();
