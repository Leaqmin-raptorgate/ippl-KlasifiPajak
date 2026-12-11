# Demo KlasifiPajak

Use a fresh Compose volume and the academic 2026 ruleset. From the repository root:

```sh
docker compose -p kpa down -v   # reset: discards the demo database volume
docker compose -p kpa up -d --build mysql migrate api frontend
docker compose -p kpa exec -T api python backend/scripts/seed_demo.py
```

Open `http://127.0.0.1:5173`. The accounts and passwords are synthetic. The free account is `gratis@klasifipajak.demo` / `DemoGratis10`; the paid account is `berbayar@klasifipajak.demo` / `DemoBayar10`. The seed explicitly verifies its synthetic accounts. Its paid access is for demonstration. The dashboard figures below describe the paid account before adding or editing its transactions, with the seeded 2026 rows on or before the current Jakarta date. Restart with a fresh volume for the same figures after changing data.

1. **Onboarding and guidance.** For a fresh signup, configure SMTP and use a test inbox you can open. Choose “Daftar”, enter the name, email, and password, then choose “Buat akun”. Open the verification link, confirm the address, and sign in. The app opens profile setup. Enter a fictitious name and choose an NIB status. Use the profile edit control to add any applicable details. Show that saving the profile returns to Dasbor. For the remaining demo, sign in to the seeded free account using the same login form.
2. **Manual transaction and classification.** Choose “Catat transaksi”. Enter `2026-10-15` for “Tanggal transaksi”, `PT Sumber Makmur` for “Nama klien atau lawan transaksi”, `Penjualan sembako` for “Deskripsi layanan atau barang”, `1000000` for “Nominal bruto (omzet tercatat)”, and `INV-DEMO-MANUAL` as the invoice. Choose “Simpan dan klasifikasikan”. The detail shows the recorded **Rp 1.000.000**, “Kategori yang ditetapkan” as Usaha and the source of classification. This transaction belongs to the free account and does not change the paid-account figures below.
3. **Clarification.** Open “Daftar transaksi”, find invoice `INV-G-003`, and open it. The detail says “Belum terklasifikasi” and presents a question with four choices. Choose “Penjualan barang atau usaha” (matching the grocery store profile). “Pertanyaan sudah dijawab” appears with “Baris ini sekarang tercatat sebagai Usaha, dan sumbernya sudah berganti ke Klarifikasi.”, and “Kategori yang ditetapkan” updates to Usaha. If AI is unavailable, this rule-based question is the fallback; no live AI is needed to show it.
4. **Receipt OCR.** Sign out and sign in to the paid account. On “Catat transaksi pendapatan”, choose “Unggah bukti transaksi”, supply AI consent when prompted, and choose a fictitious JPEG or PNG receipt. This needs live keys, see #29. Review the extracted fields; saving confirms them and creates a transaction. For the exact dashboard figures below, cancel without saving. If OCR is unavailable, show “Unggah bukti transaksi” and explain that the same fields can be entered manually; do not imply that OCR ran.
5. **Dashboard thresholds.** Open the dashboard on the paid account without saving a new transaction. “Sisa omzet bebas pajak” is **Rp 0** of the **Rp 500.000.000** business band. The recorded usaha omzet is **Rp 3.925.000.000**. The “Omzet gabungan mendekati batas tahun berjalan” notice reports **Rp 3.932.500.000** combined against **Rp 4.800.000.000**. The seeded compute path reports total final tax of **Rp 17.125.000** across its monthly rows. In the monthly table, September tax is **Rp 17.000.000** and October tax is **Rp 125.000**, which was already withheld at source, so the amount still to pay (“Kurang bayar” / “sisa”) is **Rp 17.000.000**. These amounts come from the app's academic ruleset and seeded records, not live tax advice.
6. **Workpaper PDF.** On the paid dashboard choose “Unduh workpaper”. Open the PDF and show the ruleset, monthly lines and workpaper disclaimer. The PDF is a working paper, not a filed return.
7. **Assistant.** Open the assistant, enter `Kenapa transaksi saya masuk kategori pekerjaan bebas, bukan usaha?` in “Pertanyaan Anda” and choose “Kirim pertanyaan”. This needs live keys, see #29. If unavailable, show the assistant page and its “Asisten hanya membaca” explanation or the service-unavailable message; explain that it reads existing results rather than computing them.
8. **Subscription purchase.** Sign in with a free test account whose inbox
   you can open. Find “Tingkat akun dan paket” under Langganan and choose
   “Pilih paket Rp 25.000”. Finish a Midtrans Sandbox payment, verify the browser
   return to `/langganan/kembali`, confirm that the order is marked “Lunas”
   and the account shows its paid-access expiry, and check the
   subscription receipt in the inbox. Record the return behavior separately
   when checking whether the dashboard Finish URL is needed under #47.

The application is not an SPT, does not calculate Pasal 17, and is not DJP software.
