import React, { useState, useEffect } from 'react';
import { db } from '../lib/storage';
import { UserSession } from '../types';
import { buildRaporViewHtml, formatDate } from '../lib/pdf';
import { CheckSquare, Award, Calendar, AlertCircle, Printer, FileText, Save } from 'lucide-react';

interface SantriPortalViewProps {
  user: UserSession;
  view: 'mutabaah' | 'rapor';
}

export const SantriPortalView: React.FC<SantriPortalViewProps> = ({ user, view }) => {
  const isRapor = view === 'rapor';
  const [mutabaahData, setMutabaahData] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Isi mutaba'ah mandiri
  const lokalIso = (t: Date) =>
    `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  const hariIni = lokalIso(new Date());
  const tujuhHariLalu = lokalIso(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 7));
  const [tglIsi, setTglIsi] = useState(hariIni);
  const [centang, setCentang] = useState<string[]>([]);
  const [simpan, setSimpan] = useState(false);
  const [pesan, setPesan] = useState<{ ok: boolean; teks: string } | null>(null);

  useEffect(() => {
    if (!isRapor) {
      loadMutabaah();
    }
  }, [view]);

  // Rapor digital (hanya tampilan, tidak untuk dicetak)
  const [tipeRapor, setTipeRapor] = useState<'akademik' | 'pondok'>('akademik');
  const [raporHtml, setRaporHtml] = useState('');
  const [raporError, setRaporError] = useState('');
  const [raporLoading, setRaporLoading] = useState(false);

  useEffect(() => {
    if (!isRapor) return;
    let batal = false;
    setRaporLoading(true);
    setRaporError('');
    setRaporHtml('');
    db.muatRaporSaya({ tipe: tipeRapor })
      .then(data => { if (!batal) setRaporHtml(buildRaporViewHtml(data)); })
      .catch((err: any) => { if (!batal) setRaporError(err?.message || 'Rapor belum diterbitkan oleh wali kelas.'); })
      .finally(() => { if (!batal) setRaporLoading(false); });
    return () => { batal = true; };
  }, [isRapor, tipeRapor]);

  const loadMutabaah = async () => {
    setLoading(true);
    try {
      const res = await db.muatMutabaahSaya();
      setMutabaahData(res);
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat data mutabaah.');
    } finally {
      setLoading(false);
    }
  };

  // Isi centang otomatis dari catatan yang sudah ada pada tanggal terpilih.
  useEffect(() => {
    if (!mutabaahData) return;
    const ada = (mutabaahData.rows || []).find((r: any) => String(r.tanggal).slice(0, 10) === tglIsi);
    setCentang(ada && ada.selesai ? String(ada.selesai).split(',').filter(Boolean) : []);
    setPesan(null);
  }, [tglIsi, mutabaahData]);

  const handleSimpanIsian = async () => {
    setSimpan(true);
    setPesan(null);
    try {
      await db.isiMutabaahSaya({ tanggal: tglIsi, selesai: centang });
      loadMutabaah();
      setPesan({ ok: true, teks: 'Tersimpan. Barakallahu fiikum.' });
    } catch (err: any) {
      setPesan({ ok: false, teks: err?.message || 'Gagal menyimpan.' });
    } finally {
      setSimpan(false);
    }
  };

  if (isRapor) {
    const tab = (t: 'akademik' | 'pondok', label: string) => (
      <button
        type="button"
        onClick={() => setTipeRapor(t)}
        className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
          tipeRapor === t ? 'bg-[#1B5558] text-white' : 'border border-[#1B5558] text-[#1B5558] hover:bg-emerald-50'
        }`}
      >
        {label}
      </button>
    );

    return (
      <div className="space-y-4 max-w-5xl mx-auto">
        {/* Saat halaman ini dicetak, seluruh isinya disembunyikan. */}
        <style>{`@media print { html, body { display: none !important; } }`}</style>

        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-[#1B5558] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">Rapor Digital</h2>
              <p className="text-xs text-slate-500">Tampilan layar saja, tidak untuk dicetak atau diunduh.</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {tab('akademik', 'Rapor Akademik')}
            {tab('pondok', 'Rapor Pondok')}
          </div>
        </div>

        {raporError ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{raporError}</span>
          </div>
        ) : raporLoading ? (
          <div className="py-16 text-center text-xs text-slate-400">Memuat rapor...</div>
        ) : (
          <iframe
            title="Rapor Digital"
            sandbox="allow-scripts"
            srcDoc={raporHtml}
            className="w-full rounded-2xl border border-slate-200 bg-white"
            style={{ height: '78vh' }}
          />
        )}
      </div>
    );
  }

  // Mutaba'ah Saya
  const items = mutabaahData?.items || [];
  const rows = mutabaahData?.rows || [];
  const n = rows.length;

  const selIds = (r: any) => (r.selesai || '').split(',');
  const getPct = (it: any) =>
    n ? Math.round((100 * rows.filter((r: any) => selIds(r).includes(it.id)).length) / n) : 0;

  const groups = [...new Set(items.map((i: any) => i.kelompok))];
  const recentDays = rows.slice().sort((a: any, b: any) => b.tanggal.localeCompare(a.tanggal)).slice(0, 14);

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Title Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">Mutaba'ah Yaumiyah Mandiri</h2>
          <p className="text-xs text-slate-500">
            {mutabaahData?.siswa?.nama} • Kelas {mutabaahData?.siswa?.kelas} ({n} hari tercatat di semester ini)
          </p>
        </div>
      </div>

      {/* Formulir isi mutaba'ah */}
      {!error && items.length > 0 && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700">Isi Mutaba'ah Hari Ini</h3>
              <p className="text-[11px] text-slate-500">Centang ibadah yang sudah dikerjakan. Bisa diisi untuk 7 hari terakhir.</p>
            </div>
            <input
              type="date"
              value={tglIsi}
              min={tujuhHariLalu}
              max={hariIni}
              onChange={e => setTglIsi(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5558]"
            />
          </div>

          {groups.map((g: any) => (
            <div key={g}>
              <div className="text-[11px] font-bold text-slate-600 uppercase mb-1.5">{g}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {items.filter((i: any) => i.kelompok === g).map((it: any) => (
                  <label key={it.id} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs cursor-pointer hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={centang.includes(it.id)}
                      onChange={e => setCentang(prev => e.target.checked ? [...prev, it.id] : prev.filter(x => x !== it.id))}
                      className="w-4 h-4 accent-[#1B5558]"
                    />
                    <span>{it.nama}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}

          {pesan && (
            <div className={`p-2.5 rounded-lg text-xs font-medium border ${pesan.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
              {pesan.teks}
            </div>
          )}

          <button
            type="button"
            disabled={simpan}
            onClick={handleSimpanIsian}
            className="px-5 py-2 rounded-lg bg-[#1B5558] hover:bg-[#143F41] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {simpan ? 'Menyimpan...' : 'Simpan Mutaba\'ah'}
          </button>
        </div>
      )}

      {error ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      ) : loading ? (
        <div className="py-16 text-center text-xs text-slate-400">Memuat statistik mutaba'ah ananda...</div>
      ) : n === 0 ? (
        <div className="p-12 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
          Belum ada catatan mutaba'ah yang tercatat pada semester ini.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Group Summaries */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
              Keterlaksanaan Ibadah per Kategori
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {groups.map((g: any) => {
                const its = items.filter((i: any) => i.kelompok === g);
                const avgPct = its.length ? Math.round(its.reduce((t: number, i: any) => t + getPct(i), 0) / its.length) : 0;
                return (
                  <div key={g} className="p-4 bg-slate-50/70 border border-slate-200 rounded-xl space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-800">{g}</span>
                      <span className="font-extrabold text-[#1B5558]">{avgPct}%</span>
                    </div>
                    <div className="h-2.5 bg-slate-200 rounded-full overflow-hidden">
                      <div className="h-full bg-[#1B5558] rounded-full transition-all duration-300" style={{ width: `${avgPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Breakdown Per Devotion */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
              Konsistensi Masing-Masing Ibadah
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {items.map((i: any) => {
                const pct = getPct(i);
                return (
                  <div key={i.id} className="p-3 rounded-lg border border-slate-200 bg-white space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-800 font-medium">{i.nama}</span>
                      <span className="font-bold text-slate-700">{pct}%</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent 14 Days List */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 font-bold text-xs uppercase tracking-wider text-slate-700">
              Riwayat 14 Hari Terakhir
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#E9F2F2] text-[#1B5558] border-b border-slate-200 font-bold uppercase text-[11px]">
                    <th className="py-2.5 px-4 w-28">Tanggal</th>
                    <th className="py-2.5 px-4 w-36">Terlaksana</th>
                    <th className="py-2.5 px-4">Ibadah Belum Terlaksana</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {recentDays.map((r: any) => {
                    const s = selIds(r);
                    const miss = items.filter((i: any) => !s.includes(i.id)).map((i: any) => i.nama);
                    return (
                      <tr key={r.tanggal} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-4 font-mono font-medium">{formatDate(r.tanggal)}</td>
                        <td className="py-2.5 px-4 font-bold text-[#1B5558]">
                          {items.length - miss.length} dari {items.length}
                        </td>
                        <td className="py-2.5 px-4 text-slate-500">
                          {miss.length ? miss.join(', ') : <span className="text-emerald-600 font-semibold">Lengkap Seluruhnya</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
