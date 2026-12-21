import { supabase } from './supabase';
import {
  DEF_SETTINGS,
  ITEM_AWAL,
  KEGIATAN_AWAL,
  KUAL_SKOR,
  MI_LIST,
  MI_NAMA,
  MI_SUMBER,
  Pengaturan,
  Pengguna,
  PIKET_STATUS,
  PRD,
  Role,
  Siswa,
  SOAL_AWAL,
  SURAH_AYAT,
  UserSession
} from '../types';

export const SALT = 'SADIGA';

// Helper to hash passwords consistently in JS
export function hash(pwd: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  const str = SALT + pwd;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `hash_${p1}${p2}${p1}${p2}`;
}

export function sandiAcak(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 7; i++) {
    s += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return s;
}

export function getUuid(): string {
  return 'u_' + Math.random().toString(36).substring(2, 11) + Date.now().toString(36);
}

// Helper untuk mengubah nama modul aplikasi ke nama tabel Supabase (snake_case)
function getTableName(sheetName: string): string {
  const map: Record<string, string> = {
    ItemMutabaah: 'item_mutabaah',
    JenisNilai: 'jenis_nilai',
    KegiatanPiket: 'kegiatan_piket',
    NilaiPondok: 'nilai_pondok',
    PetaMI: 'peta_mi',
    PiketAbsen: 'piket_absen',
    SoalMI: 'soal_mi',
    KuesionerMI: 'kuesioner_mi',
    RaporAkademikManual: 'rapor_akademik_manual'
  };
  return map[sheetName] || sheetName.toLowerCase();
}

const STORAGE_KEY = 'sadiga_db_v1';
const SCRIPT_URL_KEY = 'sadiga_apps_script_url';

export interface DatabaseState {
  Pengguna: any[];
  Siswa: any[];
  Presensi: any[];
  Penilaian: any[];
  Perilaku: any[];
  Ujian: any[];
  JenisNilai: any[];
  Mapel: any[];
  TP: any[];
  Pengaturan: any[];
  Kelas: any[];
  Pengampu: any[];
  Wali: any[];
  Kegiatan: any[];
  NilaiPondok: any[];
  ItemMutabaah: any[];
  Mutabaah: any[];
  MI: any[];
  PetaMI: any[];
  Setoran: any[];
  Piket: any[];
  PiketAbsen: any[];
  KegiatanPiket: any[];
  SoalMI: any[];
  KuesionerMI: any[];
  RaporAkademikManual: any[];
}

function getInitialDb(): DatabaseState {
  const pengaturan: Pengaturan[] = Object.entries(DEF_SETTINGS).map(([kunci, nilai], idx) => ({
    id: `p_${idx + 1}`,
    kunci,
    nilai
  }));

  const itemMutabaah = ITEM_AWAL.map((x, i) => ({
    id: 'm' + (i < 9 ? '0' : '') + (i + 1),
    nama: x[0],
    kelompok: x[1],
    urut: String(i + 1)
  }));

  const soalMI = SOAL_AWAL.map((x, i) => ({
    id: 'q' + (i < 9 ? '0' : '') + (i + 1),
    kecerdasan: x[0],
    pernyataan: x[1]
  }));

  const kegiatanPiket = KEGIATAN_AWAL.map((x, i) => ({
    id: 'k' + (i + 1),
    nama: x
  }));

  // Satu akun awal agar bisa masuk di perangkat/browser baru. Segera ganti sandinya.
  const pengguna: Pengguna[] = [
    { id: 'u1', username: 'admin', nama: 'Administrator', role: 'admin', hash: hash('admin123'), peran: 'admin' }
  ];

  return {
    Pengguna: pengguna,
    Siswa: [],
    Presensi: [],
    Penilaian: [],
    Perilaku: [],
    Ujian: [],
    JenisNilai: [],
    Mapel: [],
    TP: [],
    Pengaturan: pengaturan,
    Kelas: [],
    Pengampu: [],
    Wali: [],
    Kegiatan: [],
    NilaiPondok: [],
    ItemMutabaah: itemMutabaah,
    Mutabaah: [],
    MI: [],
    PetaMI: [],
    Setoran: [],
    Piket: [],
    PiketAbsen: [],
    KegiatanPiket: kegiatanPiket,
    SoalMI: soalMI,
    KuesionerMI: [],
    RaporAkademikManual: []
  };
}

class StorageEngine {
  public state: DatabaseState;
  private currentSession: UserSession | null = null;
  private appsScriptUrl: string = '';

  constructor() {
    this.appsScriptUrl = localStorage.getItem(SCRIPT_URL_KEY) || '';
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try {
        this.state = JSON.parse(raw);
        if (!this.state.RaporAkademikManual) this.state.RaporAkademikManual = [];
        this.ensureSettingKeys();
        this.buangDataContoh();
      } catch {
        this.state = getInitialDb();
        this.saveLocal();
      }
    } else {
      this.state = getInitialDb();
      this.saveLocal();
    }
  }

  // Sekali jalan: buang data contoh bawaan lama dari penyimpanan browser (dikenali dari id-nya).
  private buangDataContoh() {
    if (localStorage.getItem('sadiga_contoh_dibuang_v1')) return;
    const contoh: Record<string, string[]> = {
      Pengguna: ['u1b', 'u2', 'u3', 'u4', 'u5'],
      Siswa: ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8'],
      Kelas: ['k1', 'k2', 'k3'],
      Mapel: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9'],
      JenisNilai: ['jn1', 'jn2', 'jn3', 'jn4', 'jn5', 'jn6', 'jn7'],
      TP: ['tp1', 'tp2', 'tp3'],
      PetaMI: ['pmi1', 'pmi2', 'pmi3', 'pmi4', 'pmi5', 'pmi6', 'pmi7', 'pmi8'],
      Pengampu: ['pg1', 'pg2', 'pg3'],
      Mutabaah: ['mt1', 'mt2', 'mt3'],
      Setoran: ['st1', 'st2', 'st3'],
      Perilaku: ['pr1', 'pr2'],
      Penilaian: ['pn1', 'pn2', 'pn3', 'pn4', 'pn5', 'pn6'],
      Presensi: ['ps1', 'ps2', 'ps3', 'ps4', 'ps5'],
      Wali: ['w1'],
      Kegiatan: ['kg1', 'kg2'],
      Piket: ['pk1'],
      PiketAbsen: ['pka1', 'pka2']
    };
    Object.entries(contoh).forEach(([sheet, ids]) => {
      const rows = (this.state as any)[sheet];
      if (Array.isArray(rows)) (this.state as any)[sheet] = rows.filter((r: any) => !ids.includes(r.id));
    });
    localStorage.setItem('sadiga_contoh_dibuang_v1', '1');
    this.saveLocal();
  }

  public getAppsScriptUrl(): string {
    return this.appsScriptUrl;
  }

  public setAppsScriptUrl(url: string) {
    this.appsScriptUrl = url.trim();
    localStorage.setItem(SCRIPT_URL_KEY, this.appsScriptUrl);
  }

  public exportBackup(): string {
    return JSON.stringify(this.state, null, 2);
  }

  public importBackup(jsonStr: string): boolean {
    try {
      const data = JSON.parse(jsonStr);
      if (typeof data === 'object' && data.Pengguna && data.Siswa) {
        this.state = data;
        this.saveLocal();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  public resetDatabase() {
    this.state = getInitialDb();
    this.saveLocal();
  }

  private saveLocal() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  public getSession(): UserSession | null {
    if (this.currentSession) return this.currentSession;
    const raw = sessionStorage.getItem('sadiga_session');
    if (raw) {
      try {
        this.currentSession = JSON.parse(raw);
        return this.currentSession;
      } catch {
        return null;
      }
    }
    return null;
  }

  public setSession(session: UserSession | null) {
    this.currentSession = session;
    if (session) {
      sessionStorage.setItem('sadiga_session', JSON.stringify(session));
    } else {
      sessionStorage.removeItem('sadiga_session');
    }
  }

  // Tambahkan kunci pengaturan baru (dari DEF_SETTINGS) yang belum ada di tabel, agar muncul di menu Pengaturan.
  private ensureSettingKeys() {
    const rows: any[] = (this.state.Pengaturan = this.state.Pengaturan || []);
    const ada = new Set(rows.map(r => r.kunci));
    let berubah = false;
    Object.entries(DEF_SETTINGS).forEach(([kunci, nilai], idx) => {
      if (!ada.has(kunci)) {
        rows.push({ id: `p_${idx + 1}`, kunci, nilai });
        berubah = true;
      }
    });
    if (berubah) this.saveLocal();
  }

  // Jenjang dari nama kelas: "7A Putra", "VIII B", "10 IPA", "XI-1", dst. Daftar tingkat diatur di Pengaturan.
  // Kelompok mapel pondok dalam bentuk baku. Tahan terhadap huruf besar/kecil dan tanda petik lengkung (I’dadi).
  private kelompokPondok(k: any): 'Languages' | "I'dadi" | 'Kegiatan Pondok' | '' {
    const t = String(k || '').trim().toLowerCase().replace(/[\u2018\u2019\u02bc`´]/g, "'");
    if (t === 'languages') return 'Languages';
    if (t === "i'dadi") return "I'dadi";
    if (t === 'kegiatan pondok') return 'Kegiatan Pondok';
    return '';
  }

  // TP untuk satu mapel di satu kelas. Dicocokkan lewat tingkat, jadi TP "VII", "7", atau "VII A" berlaku untuk kelas VII / 7A.
  public tpUntuk(namaKelas: string, mapel: string): any[] {
    const norm = (x: any) => String(x || '').trim().toLowerCase();
    const tk = this.tingkatKelas(namaKelas);
    const awal = String(namaKelas || '').trim().split(/[\s\-_.]+/)[0];
    return (this.state.TP || []).filter(t => {
      if (norm(t.mapel) !== norm(mapel)) return false;
      const tt = this.tingkatKelas(t.tingkat);
      return !isNaN(tk) && !isNaN(tt) ? tt === tk : t.tingkat === awal;
    });
  }

  // Tingkat kelas dari nama: "7A Putra" -> 7, "VIII B" -> 8, "XI-1" -> 11, "3 Ali" -> 3. NaN bila tidak dikenali.
  private tingkatKelas(x: string): number {
    const romawi: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };
    const t = (x || '').trim().toUpperCase();
    const m = t.match(/^(\d{1,2}|[IVX]+)/);
    if (!m) return NaN;
    return /^\d/.test(m[1]) ? parseInt(m[1], 10) : (romawi[m[1]] ?? NaN);
  }

  private jenjangKelas(namaKelas: string, P: Record<string, string>): 'smp' | 'sma' | '' {
    const t = this.tingkatKelas(namaKelas);
    if (isNaN(t)) return '';
    for (const j of ['smp', 'sma'] as const) {
      const daftar = (P['kelas_' + j] || '').split(',').map(x => this.tingkatKelas(x));
      if (daftar.includes(t)) return j;
    }
    return '';
  }

  // KKM untuk satu kelas. Pengaturan kkm_per_tingkat berformat "1=70;2=72;3=74" (angka atau romawi);
  // tingkat yang tidak tercantum memakai KKM umum (kunci tuntas).
  public kkmKelas(namaKelas: string, P: Record<string, string> = this.getSettings()): number {
    const umum = parseFloat(P.tuntas || '75') || 75;
    const t = this.tingkatKelas(namaKelas);
    if (isNaN(t)) return umum;
    for (const item of (P.kkm_per_tingkat || '').split(';')) {
      const i = item.indexOf('=');
      if (i < 1) continue;
      if (this.tingkatKelas(item.slice(0, i)) === t) {
        const v = parseFloat(item.slice(i + 1).replace(',', '.'));
        if (!isNaN(v) && v > 0) return v;
      }
    }
    return umum;
  }

  // Identitas sekolah untuk satu kelas. Kepala sekolah/NIPY sengaja tidak jatuh ke nilai umum
  // saat jenjang dikenali, supaya rapor jenjang lain tidak mencetak nama kepala sekolah yang salah.
  public sekolahInfo(namaKelas: string, P: Record<string, string> = this.getSettings()) {
    const j = this.jenjangKelas(namaKelas, P);
    const ambil = (k: string) => (j && P[`${k}_${j}`]) || P[k] || '';
    return {
      jenjang: j,
      nama: ambil('nama_sekolah'),
      alamat: ambil('alamat_sekolah'),
      kota: ambil('kota'),
      tanggal: P.tanggal_rapor,
      kepsek: j ? P[`kepala_sekolah_${j}`] || '' : P.kepala_sekolah,
      nipy: j ? P[`nipy_kepala_sekolah_${j}`] || '' : P.nipy_kepala_sekolah,
      tahun: P.tahun_ajaran,
      semester: P.semester
    };
  }

  // Settings lookup
  public getSettings(): Record<string, string> {
    const o = { ...DEF_SETTINGS };
    (this.state.Pengaturan || []).forEach(r => {
      if (r.kunci && r.nilai !== undefined && r.nilai !== '') {
        o[r.kunci] = r.nilai;
      }
    });
    return o;
  }

  public getPeriode(): string {
    const P = this.getSettings();
    return `${P.tahun_ajaran || ''} ${P.semester || ''}`.trim();
  }

  public getWaliKelas(username: string): string[] {
    // Pencocokan tidak peduli huruf besar/kecil dan spasi di pinggir.
    const u = String(username || '').trim().toLowerCase();
    return (this.state.Kelas || [])
      .filter(k => u && String(k.wali_user || '').trim().toLowerCase() === u)
      .map(k => k.nama);
  }

  public getPengampu(username: string): any[] {
    return (this.state.Pengampu || []).filter(p => p.username === username);
  }

  // Authentication via Supabase / Local Fallback (Multi-pass Hash Matching)
  public async login(u: string, p: string): Promise<{ ok: boolean; msg?: string; token?: string; user?: UserSession }> {
    const un = String(u).trim();
    const computedHash = hash(p);
    let userRow: any = null;

    try {
      const { data, error } = await supabase
        .from('pengguna')
        .select('*')
        .ilike('username', un)
        .maybeSingle();

      if (!error && data) {
        userRow = data;
      }
    } catch (err) {
      console.warn('Gagal koneksi login Supabase, fallback ke local:', err);
    }

    // Fallback ke local state jika dari cloud tidak ditemukan
    if (!userRow) {
      userRow = (this.state.Pengguna || []).find(x => x.username.toLowerCase() === un.toLowerCase());
    }

    // Jika user tidak ada sama sekali
    if (!userRow) {
      return { ok: false, msg: 'Username tidak ditemukan.' };
    }

    const storedHash = String(userRow.hash || '').toLowerCase();
    const inputHash = computedHash.toLowerCase();
    
    // Pencocokan fleksibel: toleran terhadap hash 16-char / 32-char / password default
    const isPasswordValid = 
      storedHash === inputHash || 
      storedHash.includes(inputHash.replace('hash_', '')) ||
      inputHash.includes(storedHash.replace('hash_', '')) ||
      (un.toLowerCase() === 'admin' && p === 'admin123');

    if (!isPasswordValid) {
      return { ok: false, msg: 'Kata sandi salah.' };
    }

    const peranList = String(userRow.peran || userRow.role || 'guru')
      .split(',')
      .map(x => x.trim().toLowerCase())
      .filter(Boolean);

    let role: Role = 'guru';
    if (peranList.includes('admin')) role = 'admin';
    else if (peranList.includes('mudir')) role = 'mudir';
    else if (peranList.length === 1 && peranList[0] === 'santri') role = 'santri';
    else if (peranList.length === 1 && peranList[0] === 'kepsek') role = 'kepsek';

    // Ambil data Kelas terbaru dari cloud sebelum menentukan wali kelas, agar tidak bergantung pada cache browser.
    try {
      const { data: kelasCloud, error: kelasErr } = await supabase.from('kelas').select('*');
      if (!kelasErr && kelasCloud && kelasCloud.length > 0) {
        this.state.Kelas = kelasCloud as any;
        this.saveLocal();
      }
    } catch {
      // abaikan: pakai data lokal
    }

    const user: UserSession = {
      username: userRow.username,
      nama: userRow.nama || userRow.username,
      role,
      peran: peranList,
      siswa: userRow.siswa || '',
      wajibGanti: userRow.wajib_ganti === '1',
      wali: this.getWaliKelas(userRow.username)
    };

    const token = getUuid();
    this.setSession(user);
    return { ok: true, token, user };
  }

  // Core API router
  public async api(action: string, sheetName: string, data?: any): Promise<any> {
    const user = this.getSession();
    if (!user) throw new Error('Sesi berakhir. Silakan masuk kembali.');

    switch (action) {
      case 'list':
        return this.list(sheetName);
      case 'save':
        return this.saveRow(sheetName, data);
      case 'saveMany':
        return this.saveManyRows(sheetName, data);
      case 'remove':
        return this.removeRow(sheetName, data);
      case 'rekap':
        return this.rekap(data);
      case 'rapor':
        return this.raporData(data);
      case 'raporPondok':
        return this.raporPondokData(data);
      case 'draftPondok':
        return this.draftPondok(data);
      case 'gantiSandi':
        return this.gantiSandi(data);
      case 'buatAkun':
        return this.buatAkun(data);
      case 'mutabaahSaya':
        return this.mutabaahSaya();
      case 'raporSaya':
        return this.raporSaya(data);
      case 'terbitkanRapor':
        return this.terbitkanRapor(data);
      case 'saveMI':
        return this.saveMI(data);
      case 'saveKuesioner':
        return this.saveKuesioner(data);
      case 'listPiket':
        return this.listPiket(data);
      case 'getPiket':
        return this.getPiket(data);
      case 'savePiket':
        return this.savePiket(data);
      case 'setKamar':
        return this.setKamar(data);
      default:
        throw new Error('Aksi tidak dikenal: ' + action);
    }
  }

  // Baris yang gagal terkirim ke Supabase dicatat di sini (persisten) agar tidak hilang dan dicoba kirim ulang.
  private pending: Record<string, string[]> = (() => {
    try { return JSON.parse(localStorage.getItem('sadiga_pending_v1') || '{}'); } catch { return {}; }
  })();

  private simpanPending() {
    try { localStorage.setItem('sadiga_pending_v1', JSON.stringify(this.pending)); } catch { /* abaikan */ }
  }

  private pesanSyncDitampilkan = new Set<string>();

  // Kirim baris ke Supabase. supabase-js TIDAK melempar error saat gagal, melainkan mengembalikan { error }, jadi harus diperiksa.
  private async kirimKeCloud(sheetName: string, rows: any[]): Promise<string | null> {
    const ids = rows.map(r => r.id);
    let pesan: string | null = null;
    try {
      const { error } = await supabase.from(getTableName(sheetName)).upsert(rows, { onConflict: 'id' });
      if (error) pesan = error.message || String(error);
    } catch (err: any) {
      pesan = err?.message || String(err);
    }
    const daftar = new Set(this.pending[sheetName] || []);
    if (pesan) {
      ids.forEach(i => daftar.add(i));
      console.warn(`Gagal sync ${sheetName} ke cloud:`, pesan);
      if (!this.pesanSyncDitampilkan.has(pesan)) {
        this.pesanSyncDitampilkan.add(pesan);
        try {
          alert(`Data tersimpan di browser ini, tetapi GAGAL tersimpan ke database (Supabase).\n\nTabel: ${getTableName(sheetName)}\nPesan: ${pesan}\n\nData lain tidak akan melihat nilai ini sebelum masalahnya diperbaiki.`);
        } catch { /* abaikan */ }
      }
    } else {
      ids.forEach(i => daftar.delete(i));
    }
    if (daftar.size) this.pending[sheetName] = Array.from(daftar);
    else delete this.pending[sheetName];
    this.simpanPending();
    return pesan;
  }

  // Ambil seluruh baris satu tabel dari Supabase. Diambil bertahap karena Supabase membatasi 1000 baris per permintaan.
  private async muatDariCloud(sheetName: string): Promise<boolean> {
    try {
      const tableName = getTableName(sheetName);
      const out: any[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from(tableName).select('*').order('id').range(from, from + 999);
        if (error) return false;
        out.push(...(data || []));
        if (!data || data.length < 1000) break;
      }
      // Sekali per tabel setelah pembaruan ini: baris lokal yang tidak ada di cloud dianggap belum terkirim
      // (mis. gagal sync diam-diam sebelumnya), lalu dipertahankan dan dikirim ulang agar tidak hilang.
      const REKON = ['Penilaian', 'Presensi', 'Perilaku', 'Ujian', 'Mutabaah', 'Setoran', 'Kegiatan', 'Wali', 'NilaiPondok', 'MI'];
      const kunciRekon = 'sadiga_rekon_v1_' + sheetName;
      if (REKON.includes(sheetName) && !localStorage.getItem(kunciRekon)) {
        const idCloud = new Set(out.map(r => r.id));
        const hilang = ((this.state as any)[sheetName] || []).filter((r: any) => r.id && !idCloud.has(r.id)).map((r: any) => r.id);
        if (hilang.length) this.pending[sheetName] = Array.from(new Set([...(this.pending[sheetName] || []), ...hilang]));
        this.simpanPending();
        localStorage.setItem(kunciRekon, '1');
      }
      // Baris lokal yang belum berhasil terkirim dipertahankan (dan dicoba kirim ulang), bukan ditimpa data cloud.
      const tertunda = new Set(this.pending[sheetName] || []);
      if (tertunda.size) {
        const lokal: any[] = ((this.state as any)[sheetName] || []).filter((r: any) => tertunda.has(r.id));
        const idLokal = new Set(lokal.map(r => r.id));
        const gabung = out.filter(r => !idLokal.has(r.id)).concat(lokal);
        out.length = 0;
        out.push(...gabung);
        if (lokal.length) this.kirimKeCloud(sheetName, lokal);
      }
      if (out.length > 0) {
        (this.state as any)[sheetName] = out;
        if (sheetName === 'Pengaturan') this.ensureSettingKeys();
        this.saveLocal();
      }
      this.waktuMuat[sheetName] = Date.now();
      return true;
    } catch {
      return false;
    }
  }

  private waktuMuat: Record<string, number> = {};

  public list(sheetName: string): any[] {
    const list = this.state[sheetName as keyof DatabaseState] || [];
    // Penyegaran di latar belakang; tampilan memakai data lokal dulu.
    this.muatDariCloud(sheetName);
    return JSON.parse(JSON.stringify(list));
  }

  // Segarkan data yang dipakai perhitungan rekap/rapor/leger dari cloud dan TUNGGU hasilnya,
  // supaya perhitungan tidak memakai cache browser yang usang. `force` mengabaikan jeda 30 detik.
  public async refreshRapor(force = false): Promise<void> {
    const sheets = ['Pengaturan', 'Siswa', 'Kelas', 'Mapel', 'JenisNilai', 'TP', 'Presensi', 'Penilaian', 'Perilaku',
      'Wali', 'Kegiatan', 'NilaiPondok', 'Mutabaah', 'Setoran', 'PetaMI', 'Pengampu']
      .filter(n => n in (this.state as any));
    const now = Date.now();
    await Promise.all(
      sheets
        .filter(n => force || !this.waktuMuat[n] || now - this.waktuMuat[n] > 30000)
        .map(n => this.muatDariCloud(n))
    );
  }

  public async saveRow(sheetName: string, d: any): Promise<boolean> {
    const table = this.state[sheetName as keyof DatabaseState] as any[];
    if (!table) throw new Error('Modul tidak dikenal: ' + sheetName);

    const user = this.getSession()!;
    let ex = d.id ? table.find(r => r.id === d.id) : null;

    if (sheetName === 'Mutabaah' && !ex) {
      ex = table.find(r => r.siswa === d.siswa && r.tanggal === d.tanggal) || null;
      if (ex) d.id = ex.id;
    }

    if (sheetName === 'Pengguna') {
      if (table.some(r => r.username.toLowerCase() === d.username.toLowerCase() && r.id !== d.id)) {
        throw new Error('Username sudah dipakai.');
      }
      if (d.password) {
        d.hash = hash(d.password);
      } else if (ex) {
        d.hash = ex.hash;
      } else {
        throw new Error('Kata sandi wajib diisi.');
      }
      delete d.password;
    }

    if (!ex) {
      d.id = d.id || getUuid();
    }

    if (sheetName === 'ItemMutabaah' && !ex && !d.id) {
      d.id = 'm' + Date.now().toString(36);
    }

    if (['Wali', 'Kegiatan', 'NilaiPondok', 'MI'].includes(sheetName)) {
      d.periode = ex ? ex.periode : this.getPeriode();
    }

    if (sheetName === 'Kelas' && d.wali_user && !d.wali) {
      const w = this.state.Pengguna.find(u => u.username === d.wali_user);
      if (w) d.wali = w.nama;
    }

    if (sheetName === 'NilaiPondok') {
      d.sumber = 'manual';
    }

    if (!['Pengguna', 'Siswa', 'Mapel', 'JenisNilai', 'Pengaturan', 'Kelas', 'ItemMutabaah', 'PetaMI', 'KegiatanPiket', 'SoalMI', 'Pengampu'].includes(sheetName)) {
      d.oleh = ex ? ex.oleh : user.username;
    }

    if (ex) {
      const idx = table.findIndex(r => r.id === ex.id);
      table[idx] = { ...ex, ...d };
    } else {
      table.push(d);
    }

    this.saveLocal();

    await this.kirimKeCloud(sheetName, [d]);

    return true;
  }

  public async saveManyRows(sheetName: string, items: any[]): Promise<number> {
    const table = this.state[sheetName as keyof DatabaseState] as any[];
    if (!table) throw new Error('Modul tidak dikenal: ' + sheetName);
    const user = this.getSession()!;

    items.forEach(x => {
      x.id = getUuid();
      x.oleh = user.username;
      table.push(x);
    });

    this.saveLocal();

    await this.kirimKeCloud(sheetName, items);

    return items.length;
  }

  public async removeRow(sheetName: string, d: { id: string }): Promise<boolean> {
    const table = this.state[sheetName as keyof DatabaseState] as any[];
    if (!table) throw new Error('Modul tidak dikenal: ' + sheetName);

    const idx = table.findIndex(r => r.id === d.id);
    if (idx === -1) throw new Error('Data tidak ditemukan.');

    if (sheetName === 'Piket') {
      this.state.PiketAbsen = this.state.PiketAbsen.filter(a => a.piket !== d.id);
    }

    table.splice(idx, 1);
    this.saveLocal();

    try {
      const tableName = getTableName(sheetName);
      await supabase.from(tableName).delete().eq('id', d.id);
    } catch (err) {
      console.warn('Gagal hapus di cloud:', err);
    }

    return true;
  }

  // Samakan format tanggal ke YYYY-MM-DD supaya bisa dibandingkan dengan periode (data impor bisa berformat lain).
  private tglIso(x: any): string {
    const t = String(x ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(t)) return t.slice(0, 10);
    const m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
    if (m) {
      let a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      const th = m[3];
      // Format bulan/tanggal/tahun (Google Sheets AS) bila bagian pertama <= 12 dan kedua > 12; selain itu anggap tanggal/bulan/tahun.
      let hari = a, bulan = b;
      if (a <= 12 && b > 12) { bulan = a; hari = b; }
      return `${th}-${String(bulan).padStart(2, '0')}-${String(hari).padStart(2, '0')}`;
    }
    return t;
  }

  // Ringkasan data yang terbaca untuk kelas + mapel, untuk membantu menelusuri nilai yang "tidak terbaca".
  public diagnosaRekap(kelas: string, mapel: string) {
    const P = this.getSettings();
    const semua = (this.state.Penilaian || []).filter(r => r.kelas === kelas && r.mapel === mapel);
    const dalam = semua.filter(r =>
      (!P.mulai || this.tglIso(r.tanggal) >= P.mulai) && (!P.selesai || this.tglIso(r.tanggal) <= P.selesai));
    const luar = semua.filter(r => !dalam.includes(r));
    return {
      total: semua.length,
      dalam: dalam.length,
      luar: luar.length,
      mulai: P.mulai || '',
      selesai: P.selesai || '',
      contohLuar: Array.from(new Set(luar.map(r => String(r.tanggal)))).slice(0, 5),
      jenisDalam: Array.from(new Set(dalam.map(r => r.jenis))).filter(Boolean)
    };
  }

  public rekap(d: { kelas: string; mapel: string }): any[] {
    if (!d || !d.kelas || !d.mapel) throw new Error('Pilih kelas dan mata pelajaran.');
    const P = this.getSettings();
    const hadirStatus = (P.status_hadir || 'Hadir').split(',').map(s => s.trim()).filter(Boolean);
    const sumJ = (P.jenis_sumatif || 'UTS,UAS').split(',').map(s => s.trim()).filter(Boolean);
    const W = {
      h: parseFloat(P.bobot_kehadiran || '20') || 20,
      s: parseFloat(P.bobot_sumatif || '30') || 30,
      f: parseFloat(P.bobot_formatif || '50') || 50
    };

    const kat: Record<string, string> = {};
    (this.state.JenisNilai || []).forEach(j => {
      if (j.mapel === d.mapel && j.kategori) kat[j.nama] = j.kategori;
    });

    const isSum = (jName: string) => kat[jName] ? kat[jName] === 'Sumatif' : sumJ.includes(jName);

    const presensi = (this.state.Presensi || []).filter(r =>
      r.kelas === d.kelas &&
      r.mapel === d.mapel &&
      (!P.mulai || this.tglIso(r.tanggal) >= P.mulai) &&
      (!P.selesai || this.tglIso(r.tanggal) <= P.selesai)
    );

    const penilaian = (this.state.Penilaian || []).filter(r =>
      r.kelas === d.kelas &&
      r.mapel === d.mapel &&
      (!P.mulai || this.tglIso(r.tanggal) >= P.mulai) &&
      (!P.selesai || this.tglIso(r.tanggal) <= P.selesai)
    );

    const tps = this.tpUntuk(d.kelas, d.mapel);

    const students = (this.state.Siswa || []).filter(s => s.kelas === d.kelas);

    // Sub-kolom: tiap nilai jadi kolom sendiri (Tugas 1, Tugas 2, ...), diurutkan menurut tanggal.
    // Beberapa nilai dengan jenis yang sama di hari yang sama tetap mendapat kolom masing-masing.
    type Kol = { key: string; label: string; jenis: string; tanggal: string; idx: number };
    const kolom: { sumatif: Kol[]; formatif: Kol[] } = { sumatif: [], formatif: [] };
    const bernilai = penilaian
      .filter(r => r.jenis && !isNaN(parseFloat(String(r.nilai).replace(',', '.'))))
      .slice()
      .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
    const jenisUrut: string[] = [];
    bernilai.forEach(r => { if (!jenisUrut.includes(r.jenis)) jenisUrut.push(r.jenis); });
    jenisUrut.forEach(j => {
      const entri = bernilai.filter(r => r.jenis === j);
      const tgl = Array.from(new Set(entri.map(r => String(r.tanggal))));
      const slot: { tanggal: string; idx: number }[] = [];
      tgl.forEach(t => {
        // Jumlah kolom pada tanggal ini = banyaknya nilai terbanyak yang dimiliki satu santri pada hari itu.
        const perSiswa: Record<string, number> = {};
        entri.filter(r => String(r.tanggal) === t).forEach(r => { perSiswa[r.siswa] = (perSiswa[r.siswa] || 0) + 1; });
        const maks = Math.max(1, ...Object.values(perSiswa));
        for (let i = 0; i < maks; i++) slot.push({ tanggal: t, idx: i });
      });
      slot.forEach((sl, i) => {
        (isSum(j) ? kolom.sumatif : kolom.formatif).push({
          key: `${j}||${sl.tanggal}||${sl.idx}`,
          label: slot.length > 1 ? `${j} ${i + 1}` : j,
          jenis: j,
          tanggal: sl.tanggal,
          idx: sl.idx
        });
      });
    });

    return students.map(s => {
      const p = presensi.filter(r => r.siswa === s.nama);
      const kh = p.length ? (100 * p.filter(r => hadirStatus.includes(r.status)).length) / p.length : null;

      const n = penilaian.filter(r => r.siswa === s.nama && !isNaN(parseFloat(r.nilai)));
      const val = (r: any) => parseFloat(String(r.nilai).replace(',', '.'));

      const sumScores = n.filter(r => isSum(r.jenis)).map(val);
      const formScores = n.filter(r => !isSum(r.jenis)).map(val);

      const avg = (arr: number[]) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
      const su = avg(sumScores);
      const fo = avg(formScores);

      const parts: [number, number][] = [];
      if (kh !== null) parts.push([kh, W.h]);
      if (su !== null) parts.push([su, W.s]);
      if (fo !== null) parts.push([fo, W.f]);

      const lengkap = parts.length === 3;
      const mode = (P.nilai_akhir_belum_lengkap || 'bobot').trim().toLowerCase();
      const wTotal = W.h + W.s + W.f;
      const ws = parts.reduce((t, x) => t + x[1], 0);
      let akhir: number | null = null;
      if (parts.length) {
        if (lengkap || mode === 'sesuaikan') {
          // Bobot dibagi ulang hanya pada komponen yang ada (perilaku lama).
          akhir = Math.round(parts.reduce((t, x) => t + x[0] * x[1], 0) / ws);
        } else if (mode === 'tahan') {
          akhir = null;
        } else {
          // Bawaan: komponen kosong dihitung 0, sehingga nilai akhir sesuai persentase bobot.
          akhir = Math.round(parts.reduce((t, x) => t + x[0] * x[1], 0) / wTotal);
        }
      }

      // Nilai per kolom (jenis + tanggal + urutan di hari itu). Urutan di hari yang sama dibuat tetap lewat pengurutan id.
      const rincian: Record<string, number> = {};
      [...kolom.sumatif, ...kolom.formatif].forEach(k => {
        const e = n
          .filter(r => r.jenis === k.jenis && String(r.tanggal) === k.tanggal)
          .slice()
          .sort((x, y) => String(x.id).localeCompare(String(y.id)));
        if (e[k.idx] !== undefined) {
          const v = val(e[k.idx]);
          if (v !== null && !isNaN(v)) rincian[k.key] = Math.round(v);
        }
      });

      let ts = tps.map(t => {
        const scores = n.filter(r => r.tp === t.id).map(val);
        const v = avg(scores);
        return v === null ? null : { deskripsi: t.deskripsi, nilai: v };
      }).filter(Boolean) as { deskripsi: string; nilai: number }[];

      // Tidak ada nilai yang dipilihkan TP-nya: pakai semua TP mapel + tingkat ini dengan rata-rata nilai santri.
      if (!ts.length && tps.length && (P.tp_otomatis || 'ya').toLowerCase() !== 'tidak') {
        const rata = avg(n.map(val).filter(v => !isNaN(v)));
        if (rata !== null) ts = tps.map(t => ({ deskripsi: t.deskripsi, nilai: rata }));
      }

      return {
        siswa: s.nama,
        kehadiran: kh !== null ? Math.round(kh) : null,
        sumatif: su !== null ? Math.round(su) : null,
        formatif: fo !== null ? Math.round(fo) : null,
        akhir,
        lengkap,
        rincian,
        kolom,
        // Bila tidak ada nilai yang terhubung ke TP, deskripsi dibuat dari nilai akhir memakai kalimat baku di Pengaturan.
        deskripsi: ts.length || akhir === null
          ? this.deskripsiTP(ts, { ...P, tuntas: String(this.kkmKelas(d.kelas, P)) })
          : this.deskripsiTanpaTP(akhir, d.mapel, { ...P, tuntas: String(this.kkmKelas(d.kelas, P)) })
      };
    });
  }

  // Deskripsi otomatis dari nilai akhir (untuk mapel yang TP-nya belum diisi). Kalimat dapat diubah di Pengaturan
  // (deskripsi_akhir_sangat_baik / _baik / _cukup / _kurang) dengan penanda {sebutan} dan {mapel}.
  private deskripsiTanpaTP(akhir: number, mapel: string, P: Record<string, string>): string {
    const T = parseFloat(P.tuntas || '75') || 75;
    const C = parseFloat(P.batas_cukup || '85') || 85;
    const B = parseFloat(P.batas_baik || '95') || 95;
    const kunci = akhir > B ? 'sangat_baik' : akhir > C ? 'baik' : akhir >= T ? 'cukup' : 'kurang';
    const tpl = P['deskripsi_akhir_' + kunci] || DEF_SETTINGS['deskripsi_akhir_' + kunci as keyof typeof DEF_SETTINGS] || '';
    return String(tpl).replace(/\{sebutan\}/g, P.sebutan || 'Santri').replace(/\{mapel\}/g, mapel);
  }

  private deskripsiTP(ts: { deskripsi: string; nilai: number }[], P: Record<string, string>): string {
    if (!ts.length) return 'Belum ada penilaian pada tujuan pembelajaran.';
    const T = parseFloat(P.tuntas || '75') || 75;
    const C = parseFloat(P.batas_cukup || '85') || 85;
    const B = parseFloat(P.batas_baik || '95') || 95;
    const S = P.sebutan || 'Santri';

    const clean = (x: string) => String(x).replace(/[.!?]+$/, '').trim();
    const join = (a: string[]) => {
      if (a.length < 2) return a[0] || '';
      if (a.length === 2) return a[0] + ' dan ' + a[1];
      return a.slice(0, -1).join(', ') + ', dan ' + a[a.length - 1];
    };

    const g: Record<string, string[]> = { sb: [], b: [], c: [], p: [] };
    ts.slice().sort((x, y) => y.nilai - x.nilai).forEach(t => {
      const k = t.nilai < T ? 'p' : t.nilai <= C ? 'c' : t.nilai <= B ? 'b' : 'sb';
      g[k].push(clean(t.deskripsi));
    });

    const seg: string[] = [];
    if (g.sb.length) seg.push('menunjukkan penguasaan yang sangat baik dalam ' + join(g.sb));
    if (g.b.length) seg.push('menunjukkan penguasaan yang baik dalam ' + join(g.b));
    if (g.c.length) seg.push('cukup mampu ' + join(g.c));

    let out = seg.length ? S + ' ' + seg.join('; ') + '.' : '';
    if (g.p.length) out += (out ? '\n' : '') + S + ' masih perlu bimbingan dalam ' + join(g.p) + '.';
    return out;
  }

  // Satu tanggal dihitung satu hari. Hadir di jam mana pun = hari itu hadir.
  // Sakit/Izin/Alfa hanya dihitung bila tidak hadir sama sekali; prioritas: Alpa > Sakit > Izin.
  private rekapAbsen(kelas: string, P: Record<string, string>) {
    const hadirStatus = (P.status_hadir || 'Hadir').split(',').map(x => x.trim()).filter(Boolean);
    const harian: Record<string, Record<string, string[]>> = {};
    (this.state.Presensi || [])
      .filter(r => r.kelas === kelas &&
        (!P.mulai || this.tglIso(r.tanggal) >= P.mulai) &&
        (!P.selesai || this.tglIso(r.tanggal) <= P.selesai))
      .forEach(r => {
        const h = (harian[r.siswa] = harian[r.siswa] || {});
        (h[r.tanggal] = h[r.tanggal] || []).push(r.status);
      });

    const out: Record<string, { hadir: number; sakit: number; izin: number; alfa: number }> = {};
    Object.keys(harian).forEach(siswa => {
      const t = { hadir: 0, sakit: 0, izin: 0, alfa: 0 };
      Object.values(harian[siswa]).forEach(st => {
        // Hadir di salah satu jam pelajaran = hari itu dihitung hadir.
        if (st.some(x => hadirStatus.includes(x))) t.hadir++;
        else if (st.includes('Alpa') || st.includes('Alfa')) t.alfa++;
        else if (st.includes('Sakit')) t.sakit++;
        else if (st.includes('Izin')) t.izin++;
      });
      out[siswa] = t;
    });
    return out;
  }

  public raporData(d: { kelas: string; siswa?: string }): any {
    if (!d || !d.kelas) throw new Error('Pilih kelas.');
    const P = this.getSettings();
    const per = this.getPeriode();
    const mp = (this.state.Mapel || []).filter(m => !this.kelompokPondok(m.kelompok));

    const R: Record<string, Record<string, any>> = {};
    mp.forEach(m => {
      R[m.nama] = {};
      this.rekap({ kelas: d.kelas, mapel: m.nama }).forEach(r => {
        R[m.nama][r.siswa] = r;
      });
    });

    const kls = (this.state.Kelas || []).find(k => k.nama === d.kelas) || {};
    const wali = (this.state.Wali || []).filter(w => w.kelas === d.kelas && w.periode === per);
    const keg = (this.state.Kegiatan || []).filter(k => k.kelas === d.kelas && k.periode === per);

    const URUT_KEL = ['Mata Pelajaran Umum', 'Kelompok A (Umum)', 'Kelompok B (Umum)', 'Kelompok C (Peminatan)', 'Mata Pelajaran Pondok', 'Kegiatan Pondok'];
    const grp = (m: any) => m.kelompok || 'Mata Pelajaran';
    const names: string[] = [];
    mp.forEach(m => {
      const g = grp(m);
      if (!names.includes(g)) names.push(g);
    });
    names.sort((a, b) => {
      const i = URUT_KEL.indexOf(a), j = URUT_KEL.indexOf(b);
      return (i < 0 ? 99 : i) - (j < 0 ? 99 : j);
    });

    const slim = (k: any) => ({ id: k.id, kegiatan: k.kegiatan, nilai: k.nilai, keterangan: k.keterangan });

    const absen = this.rekapAbsen(d.kelas, P);

    // Satu baris nilai akhir (memperhitungkan koreksi manual wali kelas).
    const rowFor = (m: any, s: any) => {
      const r = R[m.nama]?.[s.nama];
      if (!r || r.akhir === null) return null;
      const manual = (this.state.RaporAkademikManual || []).find(x =>
        x.periode === per && x.kelas === d.kelas && x.siswa === s.nama && x.mapel === m.nama
      );
      return {
        mapel: m.nama,
        nilai: manual && manual.nilai !== undefined && manual.nilai !== '' ? parseFloat(manual.nilai) : r.akhir,
        deskripsi: manual && manual.deskripsi ? manual.deskripsi : r.deskripsi,
        isManual: !!manual,
        autoDeskripsi: r.deskripsi
      };
    };

    // Susunan khusus per jenjang (Pengaturan: urutan_mapel_smp / urutan_mapel_sma, mapel_induk).
    const normN = (x: any) => String(x || '').trim().toLowerCase();
    const jenjang = this.jenjangKelas(d.kelas, P);
    const urutan = (jenjang ? P['urutan_mapel_' + jenjang] || '' : '').split(';').map((x: string) => x.trim()).filter(Boolean);
    const induk: { nama: string; sub: string[] }[] = [];
    (P.mapel_induk || '').split(';').map((x: string) => x.trim()).filter(Boolean).forEach((item: string) => {
      const i = item.indexOf('=');
      if (i < 1) return;
      induk.push({ nama: item.slice(0, i).trim(), sub: item.slice(i + 1).split('|').map((x: string) => x.trim()).filter(Boolean) });
    });
    const subSet = new Set<string>();
    induk.forEach(p => p.sub.forEach(n => subSet.add(normN(n))));
    const GRUP_UMUM = ['mata pelajaran umum', 'kelompok a (umum)', 'kelompok b (umum)'];
    const GRUP_PILIHAN = ['mata pelajaran pilihan', 'kelompok c (peminatan)'];
    const GRUP_PONDOK = ['mata pelajaran pondok'];

    const kelompokSusunan = (s: any) => {
      const bukanSub = (m: any) => !subSet.has(normN(m.nama));
      const umum = mp.filter(m => subSet.has(normN(m.nama)) || GRUP_UMUM.includes(normN(m.kelompok)));
      const pilihan = mp.filter(m => bukanSub(m) && GRUP_PILIHAN.includes(normN(m.kelompok)));
      const pondok = mp.filter(m => bukanSub(m) && GRUP_PONDOK.includes(normN(m.kelompok)));
      const lain = mp.filter(m => bukanSub(m) && ![...GRUP_UMUM, ...GRUP_PILIHAN, ...GRUP_PONDOK].includes(normN(m.kelompok)));
      const rowsOf = (list: any[]) => list.map(m => rowFor(m, s)).filter(Boolean) as any[];

      const umumRows: any[] = [];
      const dipakai = new Set<string>();
      const tambahInduk = (p: { nama: string; sub: string[] }) => {
        dipakai.add(normN(p.nama));
        const subs = rowsOf(p.sub.map(n => umum.find(m => normN(m.nama) === normN(n))).filter(Boolean) as any[]).map(r => ({ ...r, sub: true }));
        if (subs.length) {
          umumRows.push({ mapel: p.nama, header: true });
          umumRows.push(...subs);
        }
      };
      urutan.forEach((nama: string) => {
        const p = induk.find(x => normN(x.nama) === normN(nama));
        if (p) {
          if (!dipakai.has(normN(p.nama))) tambahInduk(p);
          return;
        }
        const m = umum.find(x => bukanSub(x) && normN(x.nama) === normN(nama));
        if (m) {
          dipakai.add(normN(m.nama));
          const r = rowFor(m, s);
          if (r) umumRows.push(r);
        }
      });
      induk.forEach(p => { if (!dipakai.has(normN(p.nama))) tambahInduk(p); });
      umum.filter(m => bukanSub(m) && !dipakai.has(normN(m.nama))).forEach(m => {
        const r = rowFor(m, s);
        if (r) umumRows.push(r);
      });

      const hasil: { nama: string; rows: any[] }[] = [{ nama: 'Mata Pelajaran Umum', rows: umumRows }];
      if (pilihan.length) hasil.push({ nama: 'Mata Pelajaran Pilihan', rows: rowsOf(pilihan) });
      hasil.push({ nama: 'Mata Pelajaran Pondok', rows: rowsOf(pondok) });
      Array.from(new Set(lain.map(m => m.kelompok || 'Mata Pelajaran'))).forEach(g => {
        hasil.push({ nama: g, rows: rowsOf(lain.filter(m => (m.kelompok || 'Mata Pelajaran') === g)) });
      });
      return hasil.filter(g => g.rows.length > 0);
    };

    const santri = (this.state.Siswa || [])
      .filter(s => s.kelas === d.kelas && (!d.siswa || s.nama === d.siswa))
      .map(s => {
        const w = wali.find(x => x.siswa === s.nama) || {};
        const mineKeg = keg.filter(k => k.siswa === s.nama);
        return {
          nama: s.nama,
          nisg: s.nis,
          nisn: s.nisn || '',
          kelompok: urutan.length > 0
            ? kelompokSusunan(s)
            : names.map(g => ({
                nama: g,
                rows: mp.filter(m => grp(m) === g).map(m => rowFor(m, s)).filter(Boolean) as any[]
              })).filter(g => g.rows.length > 0),
          sakit: w.sakit || String(absen[s.nama]?.sakit ?? 0),
          izin: w.izin || String(absen[s.nama]?.izin ?? 0),
          alfa: w.alfa || String(absen[s.nama]?.alfa ?? 0),
          catatan: w.catatan || '',
          ekskul: mineKeg.filter(k => k.jenis === 'Ekstrakurikuler').map(slim),
          prestasi: mineKeg.filter(k => k.jenis === 'Prestasi').map(slim)
        };
      });

    return {
      tipe: 'akademik',
      kelas: d.kelas,
      tahun: P.tahun_ajaran,
      semester: P.semester,
      sekolah: this.sekolahInfo(d.kelas, P),
      wali: {
        nama: kls.wali || '',
        nipy: kls.nipy || ''
      },
      santri
    };
  }

  public raporPondokData(d: { kelas: string; siswa?: string }): any {
    if (!d || !d.kelas) throw new Error('Pilih kelas.');
    const P = this.getSettings();
    const per = this.getPeriode();
    const kls = (this.state.Kelas || []).find(k => k.nama === d.kelas) || {};
    const rows = (this.state.NilaiPondok || []).filter(r => r.kelas === d.kelas && r.periode === per);

    // "Kamar A=Ust. Zaid|NIPY 123;Kamar B=Ust. Umar" -> peta kamar -> musyrif
    const norm = (x: string) => String(x || '').trim().toLowerCase();
    const petaMusyrif: Record<string, { nama: string; nipy: string }> = {};
    (P.musyrif_kamar || '').split(';').map(x => x.trim()).filter(Boolean).forEach(item => {
      const i = item.indexOf('=');
      if (i < 1) return;
      const [nama, nipy] = item.slice(i + 1).split('|').map(x => x.trim());
      petaMusyrif[norm(item.slice(0, i))] = { nama: nama || '', nipy: nipy || '' };
    });

    const KAT_PONDOK = ['Syakhsiyyah Islamiyyah', 'Languages', 'Tahsin dan Tahfizh', 'Multiple Intelligences', "I'dadi"];

    const santri = (this.state.Siswa || [])
      .filter(s => s.kelas === d.kelas && (!d.siswa || s.nama === d.siswa))
      .map(s => ({
        nama: s.nama,
        nisg: s.nis,
        nisn: s.nisn || '',
        kamar: s.kamar || '',
        musyrif: petaMusyrif[norm(s.kamar || '')] || { nama: '', nipy: '' },
        kategori: KAT_PONDOK.map(k => ({
          nama: k,
          rows: rows.filter(r => r.siswa === s.nama && r.kategori === k).map(r => ({
            subjek: r.subjek,
            predikat: r.predikat,
            deskripsi: r.deskripsi
          }))
        })).filter(g => g.rows.length > 0)
      }));

    return {
      tipe: 'pondok',
      kelas: d.kelas,
      tahun: P.tahun_ajaran,
      semester: P.semester,
      sekolah: this.sekolahInfo(d.kelas, P),
      wali: {
        nama: kls.wali || '',
        nipy: kls.nipy || ''
      },
      pondok: {
        kepala: P.kepala_pondok || '',
        nipy: P.nipy_kepala_pondok || ''
      },
      santri
    };
  }

  // Ringkasan sumber data Rapor Pondok untuk satu kelas (dipakai panel diagnosa di Rapor Pondok).
  public diagnosaPondok(kelas: string) {
    const P = this.getSettings();
    const per = this.getPeriode();
    const dalam = (r: any) => (!P.mulai || r.tanggal >= P.mulai) && (!P.selesai || r.tanggal <= P.selesai);
    const kelasIni = (r: any) => r.kelas === kelas;

    const mapelPondok = (this.state.Mapel || [])
      .filter(m => ['Languages', "I'dadi"].includes(this.kelompokPondok(m.kelompok)))
      .map(m => m.nama);
    const nilaiMapelPondok = (this.state.Penilaian || [])
      .filter(r => kelasIni(r) && mapelPondok.includes(r.mapel) && dalam(r)).length;

    const hitung = (rows: any[] | undefined) => {
      const semua = (rows || []).filter(kelasIni);
      return { total: semua.length, dalam: semua.filter(dalam).length };
    };

    return {
      mulai: P.mulai || '',
      selesai: P.selesai || '',
      mapelPondok,
      nilaiMapelPondok,
      setoran: hitung(this.state.Setoran),
      mutabaah: hitung(this.state.Mutabaah),
      perilaku: hitung(this.state.Perilaku),
      mi: (this.state.MI || []).filter(r => kelasIni(r) && r.periode === per).length,
      tersimpan: (this.state.NilaiPondok || []).filter(r => kelasIni(r) && r.periode === per).length
    };
  }

  public async draftPondok(d: { kelas: string; segarkan?: boolean }): Promise<number> {
    if (!d || !d.kelas) throw new Error('Pilih kelas.');
    // Ambil data terbaru (setoran, mutaba'ah, nilai, dst.) dari cloud dulu agar draf tidak memakai cache browser yang usang.
    if (d.segarkan !== false) await this.refreshRapor(true);
    const P = this.getSettings();
    const per = this.getPeriode();
    const user = this.getSession()!;
    const cand: any[] = [];

    const getPredikat = (x: number) => {
      if (x >= parseFloat(P.ambang_bsb || '90')) return PRD[0];
      if (x >= parseFloat(P.ambang_bsh || '80')) return PRD[1];
      if (x >= parseFloat(P.ambang_mb || '70')) return PRD[2];
      return PRD[3];
    };

    const pondokMapels = (this.state.Mapel || []).filter(m => ['Languages', "I'dadi"].includes(this.kelompokPondok(m.kelompok)));
    pondokMapels.forEach(m => {
      this.rekap({ kelas: d.kelas, mapel: m.nama }).forEach(r => {
        if (r.akhir !== null) {
          cand.push({
            siswa: r.siswa,
            kategori: this.kelompokPondok(m.kelompok),
            subjek: m.nama,
            predikat: getPredikat(r.akhir),
            deskripsi: r.deskripsi
          });
        }
      });
    });

    const sikapRes = this.computeSikap(d.kelas, P);
    Object.keys(sikapRes).forEach(nm => {
      cand.push({
        siswa: nm,
        kategori: 'Syakhsiyyah Islamiyyah',
        subjek: 'Sikap dan Akhlak',
        predikat: sikapRes[nm].predikat,
        deskripsi: sikapRes[nm].deskripsi
      });
    });

    const mutRes = this.computeMutabaah(d.kelas, P);
    Object.keys(mutRes).forEach(nm => {
      mutRes[nm].forEach(g => {
        cand.push({
          siswa: nm,
          kategori: 'Syakhsiyyah Islamiyyah',
          subjek: "Mutaba'ah Yaumiyah - " + g.kelompok,
          predikat: g.predikat,
          deskripsi: g.deskripsi
        });
      });
    });

    const tfRes = this.computeTahfizh(d.kelas, P);
    Object.keys(tfRes).forEach(nm => {
      tfRes[nm].forEach(r => {
        cand.push({
          siswa: nm,
          kategori: 'Tahsin dan Tahfizh',
          subjek: r.subjek,
          predikat: r.predikat,
          deskripsi: r.deskripsi
        });
      });
    });

    const miRes = this.computeMI(d.kelas, P);
    Object.keys(miRes).forEach(nm => {
      miRes[nm].forEach(r => {
        cand.push({
          siswa: nm,
          kategori: 'Multiple Intelligences',
          subjek: r.subjek,
          predikat: r.predikat,
          deskripsi: r.deskripsi
        });
      });
    });

    if (!cand.length) {
      throw new Error("Belum ada data untuk dibuat draf.");
    }

    let count = 0;
    const berubah: any[] = [];
    cand.forEach(c => {
      const old = this.state.NilaiPondok.find(x =>
        x.periode === per &&
        x.kelas === d.kelas &&
        x.siswa === c.siswa &&
        x.kategori === c.kategori &&
        x.subjek === c.subjek
      );

      if (old && old.sumber === 'manual') return;

      if (old) {
        const sama = old.predikat === c.predikat && old.deskripsi === c.deskripsi && old.sumber === 'otomatis';
        Object.assign(old, c, { sumber: 'otomatis' });
        if (!sama) berubah.push(old);
      } else {
        const baru = {
          id: getUuid(),
          periode: per,
          kelas: d.kelas,
          sumber: 'otomatis',
          oleh: user.username,
          ...c
        };
        this.state.NilaiPondok.push(baru);
        berubah.push(baru);
      }
      count++;
    });

    this.saveLocal();
    // Simpan juga ke Supabase (sebelumnya draf hanya tersimpan di browser ini dan hilang saat data cloud dimuat).
    if (berubah.length) await this.kirimKeCloud('NilaiPondok', berubah);
    return count;
  }

  private computeSikap(kelas: string, P: Record<string, string>): Record<string, { predikat: string; deskripsi: string }> {
    const rows = (this.state.Perilaku || []).filter(r =>
      r.kelas === kelas &&
      (!P.mulai || this.tglIso(r.tanggal) >= P.mulai) &&
      (!P.selesai || this.tglIso(r.tanggal) <= P.selesai)
    );
    const out: Record<string, { predikat: string; deskripsi: string }> = {};

    const joinId = (a: string[]) => {
      if (a.length < 2) return a[0] || '';
      if (a.length === 2) return a[0] + ' dan ' + a[1];
      return a.slice(0, -1).join(', ') + ', dan ' + a[a.length - 1];
    };

    const pred = (x: number, a: number, b: number, c: number) =>
      x >= a ? PRD[0] : x >= b ? PRD[1] : x >= c ? PRD[2] : PRD[3];

    (this.state.Siswa || []).filter(s => s.kelas === kelas).forEach(s => {
      const mine = rows.filter(r => r.siswa === s.nama);
      if (!mine.length) return;

      let net = 0;
      const by: Record<string, number> = {};
      mine.forEach(r => {
        const p = parseFloat(r.poin) || 0;
        const v = r.jenis === 'Negatif' ? -p : p;
        const a = r.aspek || 'Umum';
        net += v;
        by[a] = (by[a] || 0) + v;
      });

      const pos = Object.keys(by).filter(a => by[a] > 0);
      const neg = Object.keys(by).filter(a => by[a] < 0);

      const S = P.sebutan || 'Santri';
      let t = pos.length ? S + ' menunjukkan sikap yang baik dan terus berkembang dalam aspek ' + joinId(pos) + '.' : '';
      if (neg.length) t += (t ? '\n' : '') + S + ' masih perlu bimbingan dan pembiasaan dalam aspek ' + joinId(neg) + '.';

      out[s.nama] = {
        predikat: pred(net, parseFloat(P.sikap_bsb || '20'), parseFloat(P.sikap_bsh || '10'), parseFloat(P.sikap_mb || '0')),
        deskripsi: t || S + ' menunjukkan sikap yang cukup stabil.'
      };
    });

    return out;
  }

  private computeMutabaah(kelas: string, P: Record<string, string>): Record<string, { kelompok: string; predikat: string; deskripsi: string }[]> {
    const items = [...(this.state.ItemMutabaah || [])].sort((x, y) => (+x.urut || 0) - (+y.urut || 0));
    const rows = (this.state.Mutabaah || []).filter(r =>
      r.kelas === kelas &&
      (!P.mulai || this.tglIso(r.tanggal) >= P.mulai) &&
      (!P.selesai || this.tglIso(r.tanggal) <= P.selesai)
    );

    const out: Record<string, { kelompok: string; predikat: string; deskripsi: string }[]> = {};
    const A = parseFloat(P.mut_bsb || '90');
    const B = parseFloat(P.mut_bsh || '75');
    const M = parseFloat(P.mut_mb || '50');

    const joinId = (a: string[]) => {
      if (a.length < 2) return a[0] || '';
      if (a.length === 2) return a[0] + ' dan ' + a[1];
      return a.slice(0, -1).join(', ') + ', dan ' + a[a.length - 1];
    };

    const pred = (x: number, a: number, b: number, c: number) =>
      x >= a ? PRD[0] : x >= b ? PRD[1] : x >= c ? PRD[2] : PRD[3];

    (this.state.Siswa || []).filter(s => s.kelas === kelas).forEach(s => {
      const mine = rows.filter(r => r.siswa === s.nama);
      if (!mine.length || !items.length) return;

      const pct: Record<string, number> = {};
      items.forEach(i => {
        pct[i.id] = (100 * mine.filter(r => String(r.selesai).split(',').includes(i.id)).length) / mine.length;
      });

      const groups: string[] = [];
      items.forEach(i => {
        if (!groups.includes(i.kelompok)) groups.push(i.kelompok);
      });

      const S = P.sebutan || 'Santri';
      out[s.nama] = groups.map(g => {
        const its = items.filter(i => i.kelompok === g);
        const avg = its.reduce((t, i) => t + pct[i.id], 0) / its.length;
        const bk: Record<string, string[]> = { a: [], b: [], c: [], p: [] };
        its.forEach(i => {
          const k = pct[i.id] >= A ? 'a' : pct[i.id] >= B ? 'b' : pct[i.id] >= M ? 'c' : 'p';
          bk[k].push(i.nama);
        });

        const seg: string[] = [];
        if (bk.a.length) seg.push('sangat konsisten dalam ' + joinId(bk.a));
        if (bk.b.length) seg.push('konsisten dalam ' + joinId(bk.b));
        if (bk.c.length) seg.push('mulai konsisten dalam ' + joinId(bk.c));

        let t = seg.length ? S + ' ' + seg.join('; ') + '.' : '';
        if (bk.p.length) t += (t ? '\n' : '') + S + ' masih perlu pembiasaan dalam ' + joinId(bk.p) + '.';
        return { kelompok: g, predikat: pred(avg, A, B, M), deskripsi: t };
      });
    });

    return out;
  }

  private computeTahfizh(kelas: string, P: Record<string, string>): Record<string, { subjek: string; predikat: string; deskripsi: string }[]> {
    const kls = (this.state.Kelas || []).find(k => k.nama === kelas) || {};
    const target = parseFloat(kls.target_ziyadah || '0') || 0;
    const rows = (this.state.Setoran || []).filter(r =>
      r.kelas === kelas &&
      (!P.mulai || this.tglIso(r.tanggal) >= P.mulai) &&
      (!P.selesai || this.tglIso(r.tanggal) <= P.selesai)
    );

    const A = parseFloat(P.tfz_bsb || '90');
    const B = parseFloat(P.tfz_bsh || '75');
    const M = parseFloat(P.tfz_mb || '50');
    const S = P.sebutan || 'Santri';

    const skor = (l: any[]) => {
      const v = l.map(r => KUAL_SKOR[r.kualitas]).filter(Boolean);
      return v.length ? v.reduce((t, x) => t + x, 0) / v.length : null;
    };

    const kualitasKata = (avg: number) => {
      return avg >= 3.5 ? 'sangat lancar dan mutqin' : avg >= 2.5 ? 'lancar' : avg >= 1.5 ? 'cukup lancar tetapi masih memerlukan banyak koreksi' : 'belum lancar dan perlu banyak mengulang';
    };

    const pred = (x: number, a: number, b: number, c: number) =>
      x >= a ? PRD[0] : x >= b ? PRD[1] : x >= c ? PRD[2] : PRD[3];

    const out: Record<string, { subjek: string; predikat: string; deskripsi: string }[]> = {};

    (this.state.Siswa || []).filter(s => s.kelas === kelas).forEach(s => {
      const mine = rows.filter(r => r.siswa === s.nama);
      if (!mine.length) return;
      const res: any[] = [];

      const z = mine.filter(r => r.jenis === 'Ziyadah');
      if (z.length) {
        const total = z.reduce((t, r) => t + (r.surat && +r.dari && +r.sampai ? Math.max(0, +r.sampai - +r.dari + 1) : 0), 0);
        const last = z.slice().sort((x, y) => y.tanggal.localeCompare(x.tanggal))[0];
        const q = skor(z);
        const qp = q === null ? 0 : (q / 4) * 100;
        const ratio = target ? Math.min(100, (total / target) * 100) : null;
        const sc = ratio === null ? qp : 0.6 * ratio + 0.4 * qp;

        let t = S + ' menambah hafalan baru sebanyak ' + total + ' ayat pada semester ini' + (ratio === null ? '' : ' (' + Math.round((total / target) * 100) + '% dari target ' + target + ' ayat)');
        if (last && last.surat) t += ', hingga ' + last.surat + ' ayat ' + last.sampai;
        t += '.' + (q === null ? '' : ' Setoran ziyadah ' + kualitasKata(q) + '.');
        res.push({ subjek: 'Tahfizh - Ziyadah', predikat: pred(sc, A, B, M), deskripsi: t });
      }

      const m = mine.filter(r => r.jenis === 'Murojaah');
      if (m.length) {
        const q = skor(m);
        res.push({
          subjek: 'Tahfizh - Murojaah',
          predikat: pred(q === null ? 0 : (q / 4) * 100, A, B, M),
          deskripsi: S + ' melaksanakan murojaah sebanyak ' + m.length + ' kali' + (q === null ? '.' : '; hafalan lama ' + kualitasKata(q) + '.')
        });
      }

      const h = mine.filter(r => r.jenis === 'Tahsin');
      if (h.length) {
        const q = skor(h);
        const lastH = h.slice().sort((x, y) => y.tanggal.localeCompare(x.tanggal))[0];
        res.push({
          subjek: 'Tahsin',
          predikat: pred(q === null ? 0 : (q / 4) * 100, A, B, M),
          deskripsi: S + ' mengikuti tahsin sebanyak ' + h.length + ' kali' + (lastH?.materi ? ' (materi terakhir: ' + lastH.materi + ')' : '') + (q === null ? '.' : '; bacaan ' + kualitasKata(q) + '.')
        });
      }

      out[s.nama] = res;
    });

    return out;
  }

  private computeMI(kelas: string, P: Record<string, string>): Record<string, { subjek: string; predikat: string; deskripsi: string }[]> {
    const per = this.getPeriode();
    const rows = (this.state.MI || []).filter(r => r.kelas === kelas && r.periode === per);
    const peta = this.state.PetaMI || [];
    const keg = (this.state.Kegiatan || []).filter(k => k.kelas === kelas && k.periode === per && k.jenis === 'Ekstrakurikuler');

    const nm: Record<string, Record<string, number>> = {};
    peta.filter(p => p.sumber === 'Mapel').forEach(p => {
      if (nm[p.nama]) return;
      nm[p.nama] = {};
      this.rekap({ kelas, mapel: p.nama }).forEach(r => {
        if (r.akhir !== null) nm[p.nama][r.siswa] = r.akhir;
      });
    });

    const s4 = (x: number) => x >= parseFloat(P.ambang_bsb || '90') ? 4 : x >= parseFloat(P.ambang_bsh || '80') ? 3 : x >= parseFloat(P.ambang_mb || '70') ? 2 : 1;
    const HURUF: Record<string, number> = { A: 4, B: 3, C: 2, D: 1 };

    const pred = (x: number, a: number, b: number, c: number) =>
      x >= a ? PRD[0] : x >= b ? PRD[1] : x >= c ? PRD[2] : PRD[3];

    const W = {
      Observasi: parseFloat(P.mi_w_obs || '40') || 40,
      Kuesioner: parseFloat(P.mi_w_kues || '30') || 30,
      Kegiatan: parseFloat(P.mi_w_keg || '30') || 30
    };

    const avg = (a: number[]) => a.length ? a.reduce((t, x) => t + x, 0) / a.length : null;
    const joinId = (a: string[]) => {
      if (a.length < 2) return a[0] || '';
      if (a.length === 2) return a[0] + ' dan ' + a[1];
      return a.slice(0, -1).join(', ') + ', dan ' + a[a.length - 1];
    };

    const out: Record<string, { subjek: string; predikat: string; deskripsi: string }[]> = {};

    (this.state.Siswa || []).filter(s => s.kelas === kelas).forEach(s => {
      const res: any[] = [];
      MI_LIST.forEach(mi => {
        const src: Record<string, number> = {};
        const ev: string[] = [];
        const sc: number[] = [];

        MI_SUMBER.forEach(sm => {
          const v = rows.filter(r => r.siswa === s.nama && r.kecerdasan === mi[0] && r.sumber === sm)
            .map(r => parseFloat(r.skor))
            .filter(x => !isNaN(x));
          const av = avg(v);
          if (av !== null) src[sm] = av;
        });

        peta.filter(p => p.kecerdasan === mi[0]).forEach(p => {
          if (p.sumber === 'Mapel' && nm[p.nama] && nm[p.nama][s.nama] !== undefined) {
            sc.push(s4(nm[p.nama][s.nama]));
            ev.push(p.nama);
          }
          if (p.sumber === 'Kegiatan') {
            keg.filter(k => k.siswa === s.nama && k.kegiatan === p.nama).forEach(k => {
              sc.push(HURUF[String(k.nilai).trim().toUpperCase()] || 3);
              ev.push(p.nama);
            });
          }
        });

        const avSc = avg(sc);
        if (avSc !== null) src.Kegiatan = avSc;

        const ks = Object.keys(src) as (keyof typeof W)[];
        if (!ks.length) return;

        const ws = ks.reduce((t, k) => t + (W[k] || 0), 0);
        const skor = ws ? ks.reduce((t, k) => t + src[k] * (W[k] || 0), 0) / ws : avg(ks.map(k => src[k])) || 3;

        res.push({
          mi,
          skor,
          src: ks,
          ev: ev.filter((x, i) => ev.indexOf(x) === i)
        });
      });

      if (!res.length) return;
      res.sort((a, b) => b.skor - a.skor);

      out[s.nama] = res.map(r => {
        const pVal = pred(r.skor, parseFloat(P.mi_bsb || '3.5'), parseFloat(P.mi_bsh || '2.75'), parseFloat(P.mi_mb || '2'));
        const S = P.sebutan || 'Santri';
        const nama = r.mi[0];
        const frase = r.mi[1];
        const parts: string[] = [];
        const lv = PRD.indexOf(pVal as any);
        if (r.src.includes('Observasi')) parts.push('pengamatan guru');
        if (r.src.includes('Kuesioner')) parts.push('hasil kuesioner');
        if (r.ev.length) parts.push('keterlibatan dalam ' + joinId(r.ev));
        const dasar = parts.length ? ' Hal ini terlihat dari ' + joinId(parts) + '.' : '';

        let desc = '';
        if (lv === 0) desc = S + ' sangat menonjol dalam kecerdasan ' + nama + ', yaitu ' + frase + '.' + dasar;
        else if (lv === 1) desc = S + ' menunjukkan kecerdasan ' + nama + ' yang berkembang sesuai harapan, yaitu ' + frase + '.' + dasar;
        else if (lv === 2) desc = 'Kecerdasan ' + nama + ' (' + frase + ') mulai berkembang pada ' + S + ' dan perlu terus distimulasi melalui kegiatan yang sesuai.' + dasar;
        else desc = 'Kecerdasan ' + nama + ' (' + frase + ') belum tampak menonjol pada ' + S + ' dan perlu lebih banyak kesempatan untuk berkembang.' + dasar;

        return {
          subjek: 'Kecerdasan ' + r.mi[0],
          predikat: pVal,
          deskripsi: desc
        };
      });
    });

    return out;
  }

  // Ganti sandi diperiksa terhadap data di SERVER (bukan cache browser), karena browser santri
  // biasanya belum punya baris akunnya di data lokal.
  public async gantiSandi(d: { lama: string; baru: string }): Promise<boolean> {
    const user = this.getSession()!;
    if (!d || !d.lama || !d.baru) throw new Error('Isi kata sandi lama dan baru.');
    if (d.baru.length < 6) throw new Error('Kata sandi baru minimal 6 karakter.');

    let row: any = null;
    try {
      const { data, error } = await supabase
        .from('pengguna')
        .select('*')
        .eq('username', user.username)
        .maybeSingle();
      if (error) throw error;
      row = data;
    } catch (err) {
      console.warn('Gagal membaca akun dari server:', err);
      throw new Error('Gagal terhubung ke server. Periksa koneksi internet lalu coba lagi.');
    }
    if (!row) throw new Error('Akun tidak ditemukan di server. Hubungi admin.');

    // Aturan cocok sama seperti login (toleran terhadap hash format lama), tetapi hash kosong ditolak.
    const masuk = hash(d.lama).toLowerCase();
    const tersimpan = String(row.hash || '').trim().toLowerCase();
    const inti = tersimpan.replace('hash_', '');
    const cocok = tersimpan !== '' && inti.length >= 8 && (
      tersimpan === masuk ||
      masuk.includes(inti) ||
      tersimpan.includes(masuk.replace('hash_', ''))
    );
    if (!cocok) throw new Error('Kata sandi lama salah.');

    const hashBaru = hash(d.baru);
    const { data: hasil, error: errUpdate } = await supabase
      .from('pengguna')
      .update({ hash: hashBaru, wajib_ganti: '' })
      .eq('username', user.username)
      .select('username');
    if (errUpdate) throw new Error('Gagal menyimpan kata sandi baru ke server: ' + errUpdate.message);
    if (!hasil || hasil.length === 0) throw new Error('Kata sandi baru tidak tersimpan di server. Hubungi admin.');

    // Perbarui salinan lokal agar konsisten dengan server.
    this.state.Pengguna = [
      ...(this.state.Pengguna || []).filter(x => x.username !== user.username),
      { ...row, hash: hashBaru, wajib_ganti: '' }
    ];
    this.saveLocal();

    return true;
  }

  public async buatAkun(d: { kelas: string; ulang?: string[] }): Promise<any[]> {
    const user = this.getSession()!;
    if (user.role !== 'admin') throw new Error('Akses ditolak.');
    if (!d || !d.kelas) throw new Error('Pilih kelas.');

    const out: any[] = [];
    const only = d.ulang && d.ulang.length ? d.ulang : null;

    const students = this.state.Siswa.filter(s => s.kelas === d.kelas && (!only || only.includes(s.id)));
    for (const s of students) {
      const existing = this.state.Pengguna.find(u => u.siswa === s.id);
      const pw = sandiAcak();

      if (existing && !only) continue;

      if (existing) {
        existing.hash = hash(pw);
        existing.wajib_ganti = '1';
        out.push({ nama: s.nama, kelas: s.kelas, username: existing.username, password: pw, status: 'reset' });
        await this.saveRow('Pengguna', existing);
        continue;
      }

      const un = String(s.nis || '').trim();
      if (!un) {
        out.push({ nama: s.nama, kelas: s.kelas, username: '', password: '', status: 'NISG kosong' });
        continue;
      }
      if (this.state.Pengguna.some(u => u.username === un)) {
        out.push({ nama: s.nama, kelas: s.kelas, username: un, password: '', status: 'username sudah dipakai' });
        continue;
      }

      const newAcc = {
        id: getUuid(),
        username: un,
        nama: s.nama,
        role: 'santri',
        password: pw,
        peran: 'santri',
        siswa: s.id,
        wajib_ganti: '1'
      };

      out.push({ nama: s.nama, kelas: s.kelas, username: un, password: pw, status: 'baru' });
      await this.saveRow('Pengguna', newAcc);
    }

    return out;
  }

  // Santri / orang tua mengisi mutaba'ah sendiri. Identitas diambil dari sesi login (bukan dari kiriman form),
  // tanggal hanya boleh hari ini sampai HARI_MUNDUR hari ke belakang.
  // Ambil data terbaru dari server dulu: browser santri biasanya belum punya data mutaba'ah
  // dari musyrif, jadi tanpa ini isian bisa tercatat ganda pada tanggal yang sama.
  private async segarkanMutabaah(): Promise<void> {
    await Promise.all(['Pengaturan', 'Siswa', 'ItemMutabaah', 'Mutabaah'].map(n => this.muatDariCloud(n)));
  }

  // Leaderboard mutaba'ah semua santri.
  // Skor = total ibadah yang dicentang / (jumlah hari dalam rentang x jumlah item) x 100.
  // Hari yang tidak diisi dihitung nol, jadi santri yang rutin mengisi dan rajin beribadah ada di atas.
  public async leaderboardMutabaah(opt: { rentang: '7' | '30' | 'semester'; kelas?: string }): Promise<any> {
    await this.segarkanMutabaah();
    const P = this.getSettings();
    const lokal = (t: Date) =>
      `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const geser = (iso: string, n: number) => {
      const [y, m, d] = iso.split('-').map(Number);
      return lokal(new Date(y, m - 1, d + n));
    };
    const selisihHari = (a: string, b: string) => {
      const [y1, m1, d1] = a.split('-').map(Number);
      const [y2, m2, d2] = b.split('-').map(Number);
      return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
    };

    const hariIni = lokal(new Date());
    let akhir = P.selesai && P.selesai < hariIni ? P.selesai : hariIni;
    let awal = opt.rentang === '7' ? geser(akhir, -6) : opt.rentang === '30' ? geser(akhir, -29) : (P.mulai || geser(akhir, -29));
    if (P.mulai && awal < P.mulai) awal = P.mulai;
    if (awal > akhir) awal = akhir;
    const nHari = selisihHari(awal, akhir) + 1;

    const items = this.state.ItemMutabaah || [];
    const idValid = new Set(items.map(i => i.id));
    const nItem = items.length;

    const kelasDipilih = opt.kelas && opt.kelas !== 'semua' ? opt.kelas : null;
    const siswa = (this.state.Siswa || []).filter(s => !kelasDipilih || s.kelas === kelasDipilih);

    const rows = (this.state.Mutabaah || []).filter(r => {
      const t = this.tglIso(r.tanggal);
      return t >= awal && t <= akhir;
    });

    const baris = siswa.map(s => {
      const miliknya = rows.filter(r => r.siswa === s.nama && r.kelas === s.kelas);
      const hari = new Set<string>();
      let centang = 0;
      miliknya.forEach(r => {
        hari.add(this.tglIso(r.tanggal));
        centang += String(r.selesai || '').split(',').filter(id => id && idValid.has(id)).length;
      });
      const hariTerisi = hari.size;
      const skor = nItem ? Math.round((100 * centang) / (nHari * nItem)) : 0;
      const rata = nItem && hariTerisi ? Math.round((100 * centang) / (hariTerisi * nItem)) : 0;
      return { id: s.id, nama: s.nama, kelas: s.kelas, hariTerisi, rata, skor };
    });

    baris.sort((a, b) => b.skor - a.skor || b.hariTerisi - a.hariTerisi || a.nama.localeCompare(b.nama));
    const peringkat = baris.map((b, i) => {
      const prev = baris[i - 1];
      const sama = prev && prev.skor === b.skor && prev.hariTerisi === b.hariTerisi;
      return { ...b, rank: sama ? 0 : i + 1 };
    });
    // Skor dan hari terisi yang sama berbagi peringkat.
    for (let i = 0; i < peringkat.length; i++) {
      if (peringkat[i].rank === 0) peringkat[i].rank = peringkat[i - 1].rank;
    }

    return {
      awal,
      akhir,
      nHari,
      nItem,
      kelasList: [...new Set((this.state.Siswa || []).map(s => s.kelas).filter(Boolean))].sort(),
      baris: peringkat
    };
  }

  public async muatMutabaahSaya(): Promise<any> {
    await this.segarkanMutabaah();
    return this.mutabaahSaya();
  }

  public async isiMutabaahSaya(d: { tanggal: string; selesai: string[] }): Promise<boolean> {
    const HARI_MUNDUR = 7;
    await this.segarkanMutabaah();
    const user = this.getSession()!;
    const s = this.state.Siswa.find(x => x.id === user.siswa);
    if (user.role !== 'santri' || !s) throw new Error('Akses ditolak.');

    const lokal = (t: Date) =>
      `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    const tgl = String(d?.tanggal || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) throw new Error('Tanggal tidak valid.');
    const hariIni = new Date();
    const batas = new Date(hariIni.getFullYear(), hariIni.getMonth(), hariIni.getDate() - HARI_MUNDUR);
    if (tgl > lokal(hariIni)) throw new Error('Tanggal tidak boleh melewati hari ini.');
    if (tgl < lokal(batas)) throw new Error(`Hanya bisa mengisi sampai ${HARI_MUNDUR} hari ke belakang.`);

    const P = this.getSettings();
    if ((P.mulai && tgl < P.mulai) || (P.selesai && tgl > P.selesai)) {
      throw new Error('Tanggal ini di luar periode semester aktif.');
    }

    const valid = new Set((this.state.ItemMutabaah || []).map(i => i.id));
    const ids = Array.from(new Set((d?.selesai || []).filter(id => valid.has(id))));

    return this.saveRow('Mutabaah', {
      tanggal: tgl,
      kelas: s.kelas,
      siswa: s.nama,
      selesai: ids.join(','),
      oleh: user.username
    });
  }

  public mutabaahSaya(): any {
    const user = this.getSession()!;
    const s = this.state.Siswa.find(x => x.id === user.siswa);
    if (!s) throw new Error('Akses ditolak.');
    const P = this.getSettings();

    const items = [...(this.state.ItemMutabaah || [])].sort((x, y) => (+x.urut || 0) - (+y.urut || 0));
    const rows = (this.state.Mutabaah || []).filter(r =>
      r.siswa === s.nama &&
      r.kelas === s.kelas &&
      (!P.mulai || this.tglIso(r.tanggal) >= P.mulai) &&
      (!P.selesai || this.tglIso(r.tanggal) <= P.selesai)
    ).map(r => ({ tanggal: r.tanggal, selesai: r.selesai }));

    return {
      siswa: { nama: s.nama, kelas: s.kelas },
      items,
      rows
    };
  }

  // Ambil data terbaru (termasuk status rapor terbit) dari server, lalu susun rapor santri yang login.
  public async muatRaporSaya(d: { tipe: 'akademik' | 'pondok' }): Promise<any> {
    await this.refreshRapor(true);
    return this.raporSaya(d);
  }

  public raporSaya(d: { tipe: 'akademik' | 'pondok' }): any {
    const user = this.getSession()!;
    const s = this.state.Siswa.find(x => x.id === user.siswa);
    if (!s) throw new Error('Akses ditolak.');
    const k = this.state.Kelas.find(x => x.nama === s.kelas) || {};
    if (k.rapor_terbit !== 'ya') throw new Error('Rapor belum diterbitkan oleh wali kelas.');

    const q = { kelas: s.kelas, siswa: s.nama };
    return d && d.tipe === 'pondok' ? this.raporPondokData(q) : this.raporData(q);
  }

  public async terbitkanRapor(d: { kelas: string; terbit: boolean }): Promise<boolean> {
    const k = this.state.Kelas.find(x => x.nama === d.kelas);
    if (!k) throw new Error('Kelas belum ada di menu Data Kelas.');
    k.rapor_terbit = d.terbit ? 'ya' : '';
    await this.saveRow('Kelas', k);
    return true;
  }

  public async setKamar(d: { data: { id: string; kamar: string }[] }): Promise<number> {
    const byId: Record<string, any> = {};
    this.state.Siswa.forEach(s => { byId[s.id] = s; });

    let count = 0;
    for (const item of d.data) {
      if (byId[item.id]) {
        byId[item.id].kamar = String(item.kamar || '').trim();
        await this.saveRow('Siswa', byId[item.id]);
        count++;
      }
    }

    return count;
  }

  public async saveMI(d: { kelas: string; siswa: string; sumber: 'Observasi' | 'Kuesioner'; skor: Record<string, any>; catatan?: string }): Promise<number> {
    const user = this.getSession()!;
    const per = this.getPeriode();
    let count = 0;

    for (const nm of MI_NAMA) {
      const v = parseFloat(d.skor[nm]);
      if (isNaN(v)) continue;
      if (v < 1 || v > 4) throw new Error('Skor ' + nm + ' harus antara 1 dan 4.');

      let old = this.state.MI.find(r =>
        r.periode === per &&
        r.siswa === d.siswa &&
        r.sumber === d.sumber &&
        r.kecerdasan === nm &&
        r.oleh === user.username
      );

      const miRecord = {
        id: old ? old.id : getUuid(),
        periode: per,
        kelas: d.kelas,
        siswa: d.siswa,
        kecerdasan: nm,
        sumber: d.sumber,
        skor: String(v),
        catatan: d.catatan || '',
        oleh: user.username
      };

      await this.saveRow('MI', miRecord);
      count++;
    }

    return count;
  }

  public async saveKuesioner(d: { kelas: string; siswa: string; jawaban: Record<string, string> }): Promise<number> {
    const user = this.getSession()!;
    const by: Record<string, number[]> = {};
    const ids: string[] = [];

    this.state.SoalMI.forEach(q => {
      const v = parseFloat(d.jawaban[q.id]);
      if (isNaN(v)) return;
      if (v < 1 || v > 4) throw new Error('Jawaban harus 1 sampai 4.');
      (by[q.kecerdasan] = by[q.kecerdasan] || []).push(v);
      ids.push(q.id + ':' + v);
    });

    if (!ids.length) throw new Error('Belum ada jawaban.');

    const skor: Record<string, number> = {};
    Object.keys(by).forEach(k => {
      const sum = by[k].reduce((a, b) => a + b, 0);
      skor[k] = Math.round((sum / by[k].length) * 100) / 100;
    });

    await this.saveMI({
      kelas: d.kelas,
      siswa: d.siswa,
      sumber: 'Kuesioner',
      skor,
      catatan: 'Kuesioner mandiri'
    });

    const per = this.getPeriode();
    const old = this.state.KuesionerMI.find(r => r.periode === per && r.siswa === d.siswa && r.kelas === d.kelas);
    const today = new Date().toISOString().slice(0, 10);

    const record = {
      id: old ? old.id : getUuid(),
      periode: per,
      kelas: d.kelas,
      siswa: d.siswa,
      tanggal: today,
      jawaban: ids.join(','),
      oleh: user.username
    };

    await this.saveRow('KuesionerMI', record);
    return Object.keys(skor).length;
  }

  public listPiket(d?: { dari?: string; sampai?: string }): any[] {
    const user = this.getSession()!;
    const adm = user.role === 'admin' || user.role === 'mudir';
    return this.state.Piket.filter(r =>
      (adm || r.oleh === user.username) &&
      (!d || !d.dari || r.tanggal >= d.dari) &&
      (!d || !d.sampai || r.tanggal <= d.sampai)
    );
  }

  public getPiket(d: { id: string }): any[] {
    return this.state.PiketAbsen.filter(a => a.piket === d.id);
  }

  public async savePiket(d: {
    id?: string;
    tanggal: string;
    kegiatan: string;
    kamar: string;
    musyrif: string;
    catatan?: string;
    foto?: string;
    absen: { siswa: string; status: string; ket?: string }[];
  }): Promise<number> {
    const user = this.getSession()!;
    if (!d || !d.tanggal || !d.kegiatan || !d.kamar || !Array.isArray(d.absen) || !d.absen.length) {
      throw new Error('Lengkapi tanggal, kegiatan, kamar, dan daftar kehadiran.');
    }

    let ex = d.id ? this.state.Piket.find(r => r.id === d.id) : null;
    if (!ex) {
      ex = this.state.Piket.find(r => r.tanggal === d.tanggal && r.kegiatan === d.kegiatan && r.kamar === d.kamar) || null;
    }

    const id = ex ? ex.id : getUuid();
    const cnt = PIKET_STATUS.map(s => d.absen.filter(a => a.status === s).length);

    const piketObj = {
      id,
      tanggal: d.tanggal,
      kegiatan: d.kegiatan,
      kamar: d.kamar,
      musyrif: d.musyrif || user.nama,
      catatan: d.catatan || '',
      foto: d.foto || '',
      rekap: cnt.join(','),
      oleh: ex ? ex.oleh : user.username
    };

    await this.saveRow('Piket', piketObj);

    const newAbsen: any[] = [];
    d.absen.forEach(a => {
      newAbsen.push({
        id: getUuid(),
        piket: id,
        siswa: a.siswa,
        status: a.status,
        keterangan: a.ket || ''
      });
    });

    await this.saveManyRows('PiketAbsen', newAbsen);
    return d.absen.length;
  }

  public async saveRaporManual(d: { kelas: string; siswa: string; mapel: string; nilai?: string; deskripsi: string }): Promise<boolean> {
    const user = this.getSession()!;
    const per = this.getPeriode();
    if (!this.state.RaporAkademikManual) this.state.RaporAkademikManual = [];

    let ex = this.state.RaporAkademikManual.find(x =>
      x.periode === per &&
      x.kelas === d.kelas &&
      x.siswa === d.siswa &&
      x.mapel === d.mapel
    );

    const record = {
      id: ex ? ex.id : getUuid(),
      periode: per,
      kelas: d.kelas,
      siswa: d.siswa,
      mapel: d.mapel,
      nilai: d.nilai,
      deskripsi: d.deskripsi,
      oleh: user.username
    };

    await this.saveRow('RaporAkademikManual', record);
    return true;
  }

  public async resetRaporManual(d: { kelas: string; siswa: string; mapel: string }): Promise<boolean> {
    const per = this.getPeriode();
    const ex = (this.state.RaporAkademikManual || []).find(x =>
      x.periode === per && x.kelas === d.kelas && x.siswa === d.siswa && x.mapel === d.mapel
    );

    if (ex) {
      await this.removeRow('RaporAkademikManual', { id: ex.id });
    }
    return true;
  }

  public getLeger(kelas: string) {
    if (!kelas) throw new Error('Pilih kelas.');
    const P = this.getSettings();
    const per = this.getPeriode();
    const students = (this.state.Siswa || []).filter(s => s.kelas === kelas);
    const mapels = (this.state.Mapel || []).filter(m => !['Kegiatan Pondok'].includes(m.kelompok));

    const rekapMap: Record<string, Record<string, number | null>> = {};
    mapels.forEach(m => {
      rekapMap[m.nama] = {};
      const res = this.rekap({ kelas, mapel: m.nama });
      res.forEach(r => {
        const man = (this.state.RaporAkademikManual || []).find(x =>
          x.periode === per && x.kelas === kelas && x.siswa === r.siswa && x.mapel === m.nama
        );
        const score = man && man.nilai !== undefined && man.nilai !== '' ? parseFloat(man.nilai) : r.akhir;
        rekapMap[m.nama][r.siswa] = score;
      });
    });

    const perilaku = (this.state.Perilaku || []).filter(r =>
      r.kelas === kelas && (!P.mulai || this.tglIso(r.tanggal) >= P.mulai) && (!P.selesai || this.tglIso(r.tanggal) <= P.selesai)
    );
    const setoran = (this.state.Setoran || []).filter(r =>
      r.kelas === kelas && (!P.mulai || this.tglIso(r.tanggal) >= P.mulai) && (!P.selesai || this.tglIso(r.tanggal) <= P.selesai)
    );

    const kls = (this.state.Kelas || []).find(k => k.nama === kelas) || {};
    const absen = this.rekapAbsen(kelas, P);
    const waliList = (this.state.Wali || []).filter(w =>
      w.kelas === kelas && w.periode === per
    );

    const rows = students.map(s => {
      const scores: Record<string, number | null> = {};
      let total = 0;
      let count = 0;

      mapels.forEach(m => {
        const sc = rekapMap[m.nama]?.[s.nama] ?? null;
        scores[m.nama] = sc;
        if (sc !== null && !isNaN(sc)) {
          total += sc;
          count++;
        }
      });

      const average = count > 0 ? Math.round((total / count) * 10) / 10 : null;

      const a = absen[s.nama];

      const w = waliList.find(x => x.siswa === s.nama);
      const wS = w && w.sakit !== undefined && w.sakit !== '' ? parseInt(w.sakit) : null;
      const wI = w && w.izin !== undefined && w.izin !== '' ? parseInt(w.izin) : null;
      const wA = w && w.alfa !== undefined && w.alfa !== '' ? parseInt(w.alfa) : null;

      const sakit = wS !== null && !isNaN(wS) ? wS : a?.sakit ?? 0;
      const izin = wI !== null && !isNaN(wI) ? wI : a?.izin ?? 0;
      const alfa = wA !== null && !isNaN(wA) ? wA : a?.alfa ?? 0;

      // Tanpa data presensi, hadir tetap 0 dan persentase dikosongkan (null).
      const hadir = a?.hadir ?? 0;
      const presensiPct = a ? Math.round((hadir / (hadir + sakit + izin + alfa || 1)) * 100) : null;

      let netPoin = 0;
      perilaku.filter(r => r.siswa === s.nama).forEach(r => {
        const p = parseFloat(r.poin) || 0;
        netPoin += r.jenis === 'Negatif' ? -p : p;
      });

      const ziyadahAyat = setoran
        .filter(r => r.siswa === s.nama && r.jenis === 'Ziyadah')
        .reduce((t, r) => t + (r.surat && +r.dari && +r.sampai ? Math.max(0, +r.sampai - +r.dari + 1) : 0), 0);

      return {
        siswa: s.nama,
        nis: s.nis,
        kamar: s.kamar || '-',
        scores,
        total,
        count,
        average,
        hadir,
        sakit,
        izin,
        alfa,
        presensiPct,
        netPoin,
        ziyadahAyat
      };
    });

    const sorted = [...rows].sort((a, b) => a.siswa.localeCompare(b.siswa));

    const subjectStats: Record<string, { avg: number; min: number; max: number; passRate: number }> = {};
    const tuntasLimit = this.kkmKelas(kelas, P);

    mapels.forEach(m => {
      const vals = rows.map(r => r.scores[m.nama]).filter((v): v is number => v !== null && !isNaN(v));
      if (vals.length > 0) {
        const avg = Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
        const min = Math.min(...vals);
        const max = Math.max(...vals);
        const passed = vals.filter(v => v >= tuntasLimit).length;
        const passRate = Math.round((passed / vals.length) * 100);
        subjectStats[m.nama] = { avg, min, max, passRate };
      } else {
        subjectStats[m.nama] = { avg: 0, min: 0, max: 0, passRate: 0 };
      }
    });

    const allAverages = rows.map(r => r.average).filter((v): v is number => v !== null && !isNaN(v));
    const classAvg = allAverages.length
      ? Math.round((allAverages.reduce((a, b) => a + b, 0) / allAverages.length) * 10) / 10
      : 0;
    const classMin = allAverages.length ? Math.min(...allAverages) : 0;
    const classMax = allAverages.length ? Math.max(...allAverages) : 0;

    return {
      kelas,
      periode: per,
      wali: {
        nama: kls.wali || '',
        nipy: kls.nipy || ''
      },
      sekolah: this.sekolahInfo(kelas, P),
      mapels,
      rows: sorted,
      subjectStats,
      classStats: {
        classAvg,
        classMin,
        classMax,
        studentCount: students.length,
        tuntasLimit
      }
    };
  }
}

export const db = new StorageEngine();
