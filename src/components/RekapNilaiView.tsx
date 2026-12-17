import React, { useState, useEffect } from 'react';
import { db } from '../lib/storage';
import { exportTableF4Pdf } from '../lib/pdf';
import { Calculator, Download, CheckCircle2, AlertTriangle, BookOpen } from 'lucide-react';

export const RekapNilaiView: React.FC = () => {
  const [kelasList, setKelasList] = useState<string[]>([]);
  const [mapelList, setMapelList] = useState<any[]>([]);
  const [kelas, setKelas] = useState('');
  const [mapel, setMapel] = useState('');
  const [rekapRows, setRekapRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [diag, setDiag] = useState<any>(null);
  const [calculated, setCalculated] = useState(false);

  useEffect(() => {
    const siswa = db.list('Siswa');
    const mp = db.list('Mapel');
    const kList = [...new Set(siswa.map(s => s.kelas).filter(Boolean))].sort();
    setKelasList(kList);
    setMapelList(mp);
    if (kList.length > 0) setKelas(kList[0]);
    if (mp.length > 0) setMapel(mp[0].nama);
  }, []);

  const handleHitung = async () => {
    if (!kelas || !mapel) {
      alert('Pilih kelas dan mata pelajaran.');
      return;
    }
    setLoading(true);
    try {
      await db.refreshRapor(true);
      const res = db.rekap({ kelas, mapel });
      setDiag(db.diagnosaRekap(kelas, mapel));
      setRekapRows(res);
      setCalculated(true);
    } catch (err: any) {
      alert(err?.message || 'Gagal menghitung rekap nilai.');
    } finally {
      setLoading(false);
    }
  };

  const kolomS: any[] = rekapRows[0]?.kolom?.sumatif || [];
  const kolomF: any[] = rekapRows[0]?.kolom?.formatif || [];

  const handleExportPdf = () => {
    const headers = [
      'Nama Santri',
      'Kehadiran (%)',
      ...kolomS.map(j => `Sumatif: ${j.label}`),
      'Sumatif (Rata-rata)',
      ...kolomF.map(j => `Formatif: ${j.label}`),
      'Formatif (Rata-rata)',
      'Nilai Akhir',
      'Deskripsi Capaian TP'
    ];
    const rows = rekapRows.map(r => [
      r.siswa,
      r.kehadiran !== null ? `${r.kehadiran}%` : '-',
      ...kolomS.map(j => (r.rincian?.[j.key] !== undefined ? r.rincian[j.key] : '-')),
      r.sumatif !== null ? r.sumatif : '-',
      ...kolomF.map(j => (r.rincian?.[j.key] !== undefined ? r.rincian[j.key] : '-')),
      r.formatif !== null ? r.formatif : '-',
      r.akhir !== null ? `${r.akhir}${r.lengkap ? '' : ' *'}` : '-',
      r.deskripsi || '-'
    ]);

    exportTableF4Pdf(`Rekap_Nilai_${mapel}_${kelas}`, headers, rows, {
      kelas,
      mapel,
      periode: db.getPeriode()
    });
  };

  const P = db.getSettings();

  return (
    <div className="space-y-4">
      {/* Top Filter and Actions */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">Rekap Nilai Akhir &amp; TP</h2>
            <p className="text-xs text-slate-500">
              Perhitungan nilai akhir terbobot (Kehadiran: {P.bobot_kehadiran}%, Sumatif: {P.bobot_sumatif}%, Formatif: {P.bobot_formatif}%) serta pembentukan deskripsi capaian otomatis standar Rapkumer.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleHitung}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1B5558] hover:bg-[#143F41] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
            >
              <Calculator className="w-3.5 h-3.5" />
              <span>{loading ? 'Menghitung...' : 'Hitung Nilai Akhir'}</span>
            </button>

            {calculated && rekapRows.length > 0 && (
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh PDF F4</span>
              </button>
            )}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Kelas</label>
            <select
              value={kelas}
              onChange={e => {
                setKelas(e.target.value);
                setCalculated(false);
              }}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5558]"
            >
              {kelasList.map(k => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Mata Pelajaran</label>
            <select
              value={mapel}
              onChange={e => {
                setMapel(e.target.value);
                setCalculated(false);
              }}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5558]"
            >
              {mapelList.map(m => (
                <option key={m.id} value={m.nama}>{m.nama}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {!calculated ? (
          <div className="py-16 px-4 text-center text-slate-400 text-xs">
            Pilih kelas dan mata pelajaran, kemudian klik <b>"Hitung Nilai Akhir"</b>.
          </div>
        ) : rekapRows.length === 0 ? (
          <div className="py-16 px-4 text-center text-slate-400 text-xs">
            Tidak ada siswa ditemukan di kelas {kelas}.
          </div>
        ) : (
          <div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#E9F2F2] text-[#1B5558] font-bold uppercase tracking-wider text-[11px]">
                    <th rowSpan={2} className="py-2.5 px-3 w-10 text-center border-b border-slate-200">No</th>
                    <th rowSpan={2} className="py-2.5 px-3 w-48 border-b border-slate-200">Nama Santri</th>
                    <th rowSpan={2} className="py-2.5 px-3 text-center border-b border-slate-200">Kehadiran</th>
                    {kolomS.length > 0
                      ? <th colSpan={kolomS.length + 1} className="py-2 px-3 text-center border-b border-emerald-200/70">Sumatif</th>
                      : <th rowSpan={2} className="py-2.5 px-3 text-center border-b border-slate-200">Sumatif</th>}
                    {kolomF.length > 0
                      ? <th colSpan={kolomF.length + 1} className="py-2 px-3 text-center border-b border-emerald-200/70">Formatif</th>
                      : <th rowSpan={2} className="py-2.5 px-3 text-center border-b border-slate-200">Formatif</th>}
                    <th rowSpan={2} className="py-2.5 px-3 text-center w-24 border-b border-slate-200">Nilai Akhir</th>
                    <th rowSpan={2} className="py-2.5 px-3 border-b border-slate-200">Deskripsi Capaian Otomatis (Rapor)</th>
                  </tr>
                  <tr className="bg-[#E9F2F2] text-[#1B5558] font-semibold text-[10px] border-b border-slate-200">
                    {kolomS.length > 0 && (
                      <>
                        {kolomS.map(j => <th key={'s' + j.key} title={j.tanggal} className="py-1.5 px-2 text-center normal-case">{j.label}</th>)}
                        <th className="py-1.5 px-2 text-center normal-case font-bold">Rata-rata</th>
                      </>
                    )}
                    {kolomF.length > 0 && (
                      <>
                        {kolomF.map(j => <th key={'f' + j.key} title={j.tanggal} className="py-1.5 px-2 text-center normal-case">{j.label}</th>)}
                        <th className="py-1.5 px-2 text-center normal-case font-bold">Rata-rata</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {rekapRows.map((r, idx) => (
                    <tr key={r.siswa} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 text-center font-mono text-slate-400">{idx + 1}</td>
                      <td className="py-3 px-3 font-semibold text-slate-900">{r.siswa}</td>
                      <td className="py-3 px-3 text-center font-mono">{r.kehadiran !== null ? `${r.kehadiran}%` : '-'}</td>
                      {kolomS.map(j => (
                        <td key={'s' + j.key} className="py-3 px-2 text-center font-mono text-slate-600">{r.rincian?.[j.key] !== undefined ? r.rincian[j.key] : '-'}</td>
                      ))}
                      <td className="py-3 px-3 text-center font-mono font-bold">{r.sumatif !== null ? r.sumatif : '-'}</td>
                      {kolomF.map(j => (
                        <td key={'f' + j.key} className="py-3 px-2 text-center font-mono text-slate-600">{r.rincian?.[j.key] !== undefined ? r.rincian[j.key] : '-'}</td>
                      ))}
                      <td className="py-3 px-3 text-center font-mono font-bold">{r.formatif !== null ? r.formatif : '-'}</td>
                      <td className="py-3 px-3 text-center">
                        <span className="inline-flex items-center justify-center font-bold text-sm px-2.5 py-0.5 rounded bg-emerald-50 text-[#1B5558] border border-emerald-200">
                          {r.akhir !== null ? r.akhir : '-'}
                        </span>
                        {!r.lengkap && (
                          <span title="Komponen belum lengkap" className="text-amber-500 font-bold ml-1">*</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600 leading-relaxed whitespace-pre-line max-w-md">
                        {r.deskripsi}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {diag && (
              <div className={'px-4 py-2 border-t text-[11px] ' + (diag.luar > 0 || diag.total === 0 ? 'bg-amber-50 text-amber-800 border-amber-100' : 'bg-slate-50 text-slate-500 border-slate-100')}>
                {diag.total === 0
                  ? 'Tidak ada data nilai untuk kelas dan mata pelajaran ini di data yang termuat.'
                  : `Terbaca ${diag.dalam} dari ${diag.total} nilai untuk mapel ini (periode ${diag.mulai || '-'} s/d ${diag.selesai || '-'}).`}
                {diag.luar > 0 && ` ${diag.luar} nilai berada di luar periode dan tidak ikut dihitung. Contoh tanggal: ${diag.contohLuar.join(', ')}.`}
              </div>
            )}
            <div className="p-4 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                Tanda bintang (*) menandakan salah satu komponen (kehadiran, sumatif, atau formatif) belum tercatat. Perlakuannya diatur di Pengaturan: nilai_akhir_belum_lengkap (bobot / sesuaikan / tahan).
              </span>
              <span>Ambang Ketuntasan TP (KKM kelas {kelas}): {db.kkmKelas(kelas, P)} (Cukup: &le;{P.batas_cukup}, Baik: &le;{P.batas_baik})</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
