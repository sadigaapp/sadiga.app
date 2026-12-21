import React, { useEffect, useState } from 'react';
import { db } from '../lib/storage';
import { UserSession } from '../types';
import { Trophy, Users, CheckCircle2, TrendingUp, AlertCircle } from 'lucide-react';

interface Props {
  user: UserSession;
}

// Santri hanya melihat 10 teratas dan posisinya sendiri. Ubah menjadi true bila
// seluruh daftar (termasuk yang belum rajin) boleh dilihat oleh santri.
const SANTRI_LIHAT_SEMUA = false;
const JUMLAH_TERATAS = 10;

const MEDALI = ['bg-amber-400', 'bg-slate-400', 'bg-orange-400'];

export const LeaderboardMutabaahView: React.FC<Props> = ({ user }) => {
  const isSantri = user.role === 'santri';
  const [rentang, setRentang] = useState<'7' | '30' | 'semester'>('7');
  const [kelas, setKelas] = useState('semua');
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let batal = false;
    setLoading(true);
    setError('');
    db.leaderboardMutabaah({ rentang, kelas })
      .then(res => { if (!batal) setData(res); })
      .catch((e: any) => { if (!batal) setError(e?.message || 'Gagal memuat leaderboard.'); })
      .finally(() => { if (!batal) setLoading(false); });
    return () => { batal = true; };
  }, [rentang, kelas]);

  const baris: any[] = data?.baris || [];
  const sudahIsi = baris.filter(b => b.hariTerisi > 0);
  const rataSkor = baris.length ? Math.round(baris.reduce((t, b) => t + b.skor, 0) / baris.length) : 0;
  const teratas = baris.filter(b => b.hariTerisi > 0).slice(0, JUMLAH_TERATAS);
  const maxSkor = Math.max(1, ...teratas.map(b => b.skor));

  const saya = isSantri ? baris.find(b => b.id === user.siswa) : null;
  const indexSaya = saya ? baris.findIndex(b => b.id === user.siswa) : -1;

  const tabel: any[] = isSantri && !SANTRI_LIHAT_SEMUA
    ? [...baris.filter(b => b.hariTerisi > 0).slice(0, JUMLAH_TERATAS), ...(saya && !teratas.some(t => t.id === saya.id) ? [saya] : [])]
    : baris;

  const tglId = (iso: string) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  };

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Judul */}
      <div className="bg-gradient-to-br from-[#1B5558] to-[#2a7a7e] text-white p-6 rounded-2xl shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Trophy className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">Leaderboard Mutaba'ah Yaumiyah</h2>
            <p className="text-sm font-semibold text-emerald-100">Yuk, berlomba-lomba dalam kebaikan!</p>
          </div>
        </div>
      </div>

      {/* Filter */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-end gap-3">
        <div>
          <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Rentang</label>
          <select
            value={rentang}
            onChange={e => setRentang(e.target.value as any)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5558]"
          >
            <option value="7">7 hari terakhir</option>
            <option value="30">30 hari terakhir</option>
            <option value="semester">Semester ini</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-bold text-slate-600 uppercase mb-1">Kelas</label>
          <select
            value={kelas}
            onChange={e => setKelas(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5558]"
          >
            <option value="semua">Semua kelas</option>
            {(data?.kelasList || []).map((k: string) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>
        </div>
        {data && (
          <p className="text-[11px] text-slate-500 sm:ml-auto">
            {tglId(data.awal)} s/d {tglId(data.akhir)} ({data.nHari} hari)
          </p>
        )}
      </div>

      {error ? (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : loading ? (
        <div className="py-16 text-center text-xs text-slate-400">Menghimpun data mutaba'ah semua santri...</div>
      ) : !data || data.nItem === 0 ? (
        <div className="p-10 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">
          Belum ada item mutaba'ah yang diatur.
        </div>
      ) : (
        <>
          {/* Ringkasan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-3">
              <Users className="w-5 h-5 text-[#1B5558]" />
              <div>
                <div className="text-lg font-extrabold text-slate-900">{baris.length}</div>
                <div className="text-[11px] text-slate-500">Santri terdaftar</div>
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-[#1B5558]" />
              <div>
                <div className="text-lg font-extrabold text-slate-900">{sudahIsi.length}</div>
                <div className="text-[11px] text-slate-500">Sudah mengisi pada rentang ini</div>
              </div>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center gap-3">
              <TrendingUp className="w-5 h-5 text-[#1B5558]" />
              <div>
                <div className="text-lg font-extrabold text-slate-900">{rataSkor}%</div>
                <div className="text-[11px] text-slate-500">Rata-rata skor</div>
              </div>
            </div>
          </div>

          {/* Posisi saya */}
          {saya && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900">
              {saya.hariTerisi > 0 ? (
                <>Peringkatmu <b>#{saya.rank}</b> dari {baris.length} santri, skor <b>{saya.skor}%</b> ({saya.hariTerisi} dari {data.nHari} hari terisi). Terus semangat!</>
              ) : (
                <>Kamu belum mengisi mutaba'ah pada rentang ini. Yuk mulai hari ini lewat menu <b>Mutaba'ah Saya</b>!</>
              )}
            </div>
          )}

          {/* Grafik */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <h3 className="font-bold text-xs uppercase tracking-wider text-slate-700 border-b border-slate-100 pb-2">
              {JUMLAH_TERATAS} Teratas
            </h3>
            {teratas.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">Belum ada santri yang mengisi pada rentang ini.</p>
            ) : (
              <div className="space-y-2">
                {teratas.map((b, i) => (
                  <div key={b.id} className="flex items-center gap-3 text-xs">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${i < 3 ? MEDALI[i] + ' text-white' : 'bg-slate-100 text-slate-600'}`}>
                      {b.rank}
                    </div>
                    <div className="w-36 sm:w-52 truncate font-semibold text-slate-800" title={`${b.nama} (${b.kelas})`}>
                      {b.nama} <span className="text-slate-400 font-normal">{b.kelas}</span>
                    </div>
                    <div className="flex-1 h-5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${saya && b.id === saya.id ? 'bg-amber-500' : 'bg-[#1B5558]'}`}
                        style={{ width: `${Math.max(3, (b.skor / maxSkor) * 100)}%` }}
                      />
                    </div>
                    <div className="w-10 text-right font-extrabold text-[#1B5558]">{b.skor}%</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tabel */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-emerald-50/70 text-[11px] uppercase text-[#1B5558] tracking-wider">
                    <th className="px-4 py-3 text-left w-14">Rank</th>
                    <th className="px-4 py-3 text-left">Nama Santri</th>
                    <th className="px-4 py-3 text-left">Kelas</th>
                    <th className="px-4 py-3 text-center">Hari Terisi</th>
                    <th className="px-4 py-3 text-center">Ibadah per Hari Terisi</th>
                    <th className="px-4 py-3 text-left w-44">Skor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tabel.map(b => {
                    const milikku = !!saya && b.id === saya.id;
                    return (
                      <tr key={b.id} className={milikku ? 'bg-amber-50' : b.hariTerisi === 0 ? 'bg-slate-50/60 text-slate-400' : ''}>
                        <td className="px-4 py-2.5 font-bold">{b.rank}</td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {b.nama}{milikku && <span className="ml-2 text-[10px] font-bold text-amber-700">(kamu)</span>}
                        </td>
                        <td className="px-4 py-2.5">{b.kelas}</td>
                        <td className="px-4 py-2.5 text-center">{b.hariTerisi}/{data.nHari}</td>
                        <td className="px-4 py-2.5 text-center">{b.hariTerisi ? `${b.rata}%` : '-'}</td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-[#1B5558] rounded-full" style={{ width: `${b.skor}%` }} />
                            </div>
                            <span className="w-9 text-right font-bold text-slate-800">{b.skor}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {isSantri && !SANTRI_LIHAT_SEMUA && indexSaya >= JUMLAH_TERATAS && (
              <p className="px-4 py-2 text-[11px] text-slate-400 border-t border-slate-100">
                Menampilkan {JUMLAH_TERATAS} teratas dan posisimu.
              </p>
            )}
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Skor = ibadah yang dicentang dibagi (jumlah hari x jumlah item mutaba'ah). Hari yang tidak diisi dihitung nol,
            jadi yang rutin mengisi dan rajin beribadah ada di atas. Santri dengan skor sama berbagi peringkat.
          </p>
        </>
      )}
    </div>
  );
};
