# Aset Audio Lokal — NETBOOK (Arsip Pembelajaran Kuno)

Folder ini menyimpan file audio lokal untuk sistem backsound dan efek suara perpustakaan fantasi.

## Daftar File Audio yang Direferensikan

Letakkan file audio berlisensi bebas / karya sendiri (format `.mp3`) dengan nama persis berikut di dalam folder `assets/audio/`:

1. `cover-theme.mp3`
   - Musik instrumental fantasi untuk halaman depan / sampul (nuansa piano, harpa, atau orkestra lembut yang tenang dan misterius).
2. `book-open.mp3`
   - Efek suara buku kuno dibuka (sampul kulit dan lembaran kertas tebal, volume lembut).
3. `reading-ambient.mp3`
   - Musik ambient fantasy berkelanjutan saat membaca materi di dalam buku.
4. `library-ambience.mp3`
   - Suara ambience perpustakaan kuno yang lembut (suasana ruangan tenang / perapian halus).
5. `page-turn.mp3`
   - Efek suara membalik lembaran kertas saat berpindah halaman.

## Catatan Penting
- Website tetap dapat menghasilkan audio perpustakaan fantasi dan efek suara secara otomatis menggunakan **Web Audio API bawaan** apabila file `.mp3` di folder ini belum diisi.
- Begitu file `.mp3` tersedia di folder `assets/audio/`, sistem audio (`audio.js`) akan otomatis mengutamakan file lokal tersebut dengan transisi fade-in/fade-out dan kontrol volume terpisah.
