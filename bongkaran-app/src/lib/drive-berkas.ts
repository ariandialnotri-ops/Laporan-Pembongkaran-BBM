/** Susun file arsip Google Drive (PDF & Excel) untuk satu laporan. Dimuat hanya saat ada yang dikirim. */
import type { AppState } from '@/lib/app-state'
import type { ClosingData } from '@/lib/closing'
import { addDays, formatBulanTahun, todayIso } from '@/lib/date'
import { blobToDataUrl } from '@/lib/image'
import type { JenisDrive } from '@/lib/drive'
import { statusBa, ringkasReport } from '@/lib/persetujuan'
import { barisPumpTest } from '@/lib/pumptest'
import { shiftLabel, type Shift } from '@/lib/shift'
import { soKosong, type SoData } from '@/lib/so'
import { akhirBulan } from '@/lib/so-cek'
import { evaluateAll, normalizeReport } from '@/lib/sop'
import { TANKS } from '@/lib/tank'
import type { TotalizerData } from '@/lib/totalizer'

export interface Berkas {
  ext: 'pdf' | 'xlsx'
  nama: string
  isi: Blob
  /** Foto bukti sudah terhapus cut-off: file lama di Drive (yang masih berfoto) tidak dipindah ke Sampah. */
  simpanLama?: boolean
}

const awal = (bulan: string) => new Date(`${bulan}-01T00:00:00`)
const bulanLalu = (bulan: string) => todayIso(addDays(awal(bulan), -1)).slice(0, 7)

export async function buatBerkas(app: AppState, jenis: JenisDrive, id: string, denganFoto: boolean): Promise<Berkas[]> {
  const s = app.settings
  if (jenis === 'ba') {
    const mentah = await app.backend.getReport(id)
    if (!mentah) throw new Error('Laporan bongkaran tidak ditemukan')
    const report = normalizeReport(mentah)
    if (statusBa(ringkasReport(report)) !== 'closed') throw new Error('BA belum disetujui ABH')
    const ex = await import('@/lib/report/export')
    const x = evaluateAll(report, app.rules).derived
    let foto: Record<string, string> | null = null
    let hilang = false
    if (denganFoto) {
      foto = {}
      const antre = Object.values(report.photos).flat()
      await Promise.all(
        Array.from({ length: 3 }, async () => {
          // Tanpa tembolok (hemat memori). Galat jaringan menggagalkan, supaya tidak tersimpan PDF tanpa foto.
          for (let p = antre.shift(); p; p = antre.shift()) {
            const blob = !p.dataUrl && p.path ? await app.backend.unduhFoto(p.path) : null
            foto![p.id] = p.dataUrl || (blob ? await blobToDataUrl(blob) : '')
            if (!foto![p.id]) hilang = true
          }
        }),
      )
    }
    const d = report.data
    const nama = `BA ${d.tanggalDatang} ${d.produk} ${d.nopol}${d.noLOs?.length ? ` LO ${d.noLOs.join(' ')}` : ''}`
    return [
      { ext: 'xlsx', nama, isi: await ex.buatBaXlsx(report, x, s) },
      { ext: 'pdf', nama, isi: await ex.buatBaPdf(report, x, s, foto), simpanLama: hilang },
    ]
  }
  if (jenis === 'closing') {
    const tanggal = id.slice(0, 10)
    const rec = (await app.backend.listCatatan<ClosingData>('closing', tanggal, tanggal)).find((r) => r.id === id)
    if (!rec) throw new Error('Closing tidak ditemukan')
    const { closingXlsx, closingPdf } = await import('@/lib/report/closing-xlsx')
    const nama = `Closing ${tanggal} ${shiftLabel(rec.shift as Shift).split(' (')[0]}`
    return [
      { ext: 'xlsx', nama, isi: await closingXlsx(rec, s) },
      { ext: 'pdf', nama, isi: await closingPdf(rec, s) },
    ]
  }
  const lalu = bulanLalu(id)
  const [so, totalizer] = await Promise.all([app.backend.listCatatan<SoData>('so', `${lalu}-01`, `${id}-01`), app.backend.listCatatan<TotalizerData>('totalizer', `${id}-01`, akhirBulan(id))])
  const rec = so.find((r) => r.id === id)
  if (!rec) throw new Error(`Stock opname ${formatBulanTahun(awal(id))} tidak ditemukan`)
  const { soXlsx, soPdf } = await import('@/lib/report/so-xlsx')
  const kosong = soKosong()
  const x = {
    bulan: id,
    settings: s,
    data: { ...kosong, ...rec.data, cash: { ...kosong.cash, ...rec.data.cash }, ttd: { ...kosong.ttd, ...rec.data.ttd } },
    lalu: so.find((r) => r.id === lalu)?.data ?? null,
    tanks: TANKS,
    nozzles: s.nozzles ?? [],
    dispensers: s.dispensers ?? [],
    totalizer,
    reports: app.reports,
    pumpTest: barisPumpTest(app.daily, s.nozzles ?? []).filter((r) => r.tanggal.startsWith(id)),
  }
  const nama = `BA Laporan Bulanan ${formatBulanTahun(awal(id))}`
  return [
    { ext: 'xlsx', nama, isi: await soXlsx(x) },
    { ext: 'pdf', nama, isi: await soPdf(x) },
  ]
}
