import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { COMPONENTS } from '../constants';
import {
  InspectionSession,
  ItemLoan,
  LabLoan,
  SchoolInventoryItem,
  SchoolSettings,
  UniversalPrintDocument,
} from '../types';
import { formatIndoDateFull, getTodayISO } from '../utils/dateUtils';
import { computeSessionDeviceMetrics, resolvePCCheckCondition } from '../utils/labDataUtils';
import { SchoolCrest } from './SchoolCrest';

export type PrintJob =
  | {
      kind: 'inspection';
      sessions: InspectionSession[];
      isBlankChecklist: boolean;
      officerName: string;
    }
  | {
      kind: 'universal';
      doc: UniversalPrintDocument;
    }
  | {
      kind: 'berita-acara-item';
      loan: ItemLoan;
      officerName: string;
    }
  | {
      kind: 'berita-acara-lab';
      booking: LabLoan;
      officerName: string;
    }
  | {
      kind: 'qr-labels';
      items: SchoolInventoryItem[];
      officerName: string;
    };

interface PrintAreaProps {
  job: PrintJob | null;
  schoolSettings: SchoolSettings;
}

const COND_SHORT_MAP: Record<string, string> = {
  Baik: 'Baik',
  Rusak: 'Rusak',
  'Tidak Ada / Hilang': 'Hilang',
  Perbaikan: 'Perbaikan',
  Dipindah: 'Dipindah',
};

export function PrintArea({ job, schoolSettings }: PrintAreaProps) {
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!job || job.kind !== 'qr-labels') return;
    let active = true;
    Promise.all(
      job.items.map(async (item) => {
        const payload = `${window.location.origin}${window.location.pathname}?qr=${encodeURIComponent(item.code)}`;
        const url = await QRCode.toDataURL(payload, { width: 180, margin: 1 });
        return [item.id, url] as const;
      })
    ).then((pairs) => {
      if (!active) return;
      const map: Record<string, string> = {};
      pairs.forEach(([id, url]) => {
        map[id] = url;
      });
      setQrMap(map);
    });
    return () => {
      active = false;
    };
  }, [job]);

  if (!job) {
    return <div id="print-area" className="hidden bg-white text-black" />;
  }

  const todayStr = formatIndoDateFull(getTodayISO());

  if (job.kind === 'universal') {
    const { doc } = job;
    const isLandscape = doc.orientation === 'landscape';
    return (
      <div
        id="print-area"
        className={`hidden bg-white text-black ${isLandscape ? 'print-landscape' : ''}`}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            borderBottom: '2px solid #0f172a',
            paddingBottom: '10px',
            marginBottom: '12px',
          }}
        >
          <SchoolCrest className="w-12 h-12 shrink-0" />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '9pt', fontWeight: 700, color: '#1e3a8a' }}>
              {schoolSettings.schoolName.toUpperCase()}
            </div>
            <h1 style={{ fontSize: '13.5pt', fontWeight: 800, margin: 0 }}>{doc.title}</h1>
            {doc.subtitle && (
              <p style={{ fontSize: '9pt', margin: '2px 0 0 0', color: '#334155' }}>
                {doc.subtitle}
              </p>
            )}
          </div>
          <div style={{ textAlign: 'right', fontSize: '8.5pt', color: '#334155' }}>
            <div>
              Tanggal Cetak: <strong>{todayStr}</strong>
            </div>
            {doc.periodLabel && (
              <div>
                Periode: <strong>{doc.periodLabel}</strong>
              </div>
            )}
            <div>
              Petugas: <strong>{doc.officerName}</strong>
            </div>
          </div>
        </div>

        {doc.summaryPairs && doc.summaryPairs.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: '8px',
              marginBottom: '12px',
            }}
          >
            {doc.summaryPairs.map((pair) => (
              <div
                key={pair.label}
                style={{
                  border: '1px solid #94a3b8',
                  padding: '6px 8px',
                  backgroundColor: '#f8fafc',
                }}
              >
                <div style={{ fontSize: '7.5pt', fontWeight: 700, color: '#475569' }}>
                  {pair.label}
                </div>
                <div style={{ fontSize: '11pt', fontWeight: 800 }}>{pair.value}</div>
              </div>
            ))}
          </div>
        )}

        <table className="print-table">
          <thead>
            <tr>
              {doc.columns.map((col) => (
                <th key={col}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {doc.rows.length === 0 ? (
              <tr>
                <td colSpan={doc.columns.length} style={{ textAlign: 'center', padding: '14px' }}>
                  Tidak ada data untuk filter yang dipilih.
                </td>
              </tr>
            ) : (
              doc.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx}>{cell}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>

        {doc.signatureMode === 'three' ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: '16px',
              marginTop: '24px',
              fontSize: '9pt',
              pageBreakInside: 'avoid',
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <p style={{ margin: 0 }}>
                Mengetahui,
                <br />
                Kepala Sekolah
              </p>
              <div style={{ height: '54px' }} />
              <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
                {schoolSettings.principalName}
              </p>
              {schoolSettings.principalNip && schoolSettings.principalNip !== '-' && (
                <p style={{ margin: 0, fontSize: '8pt' }}>NIP. {schoolSettings.principalNip}</p>
              )}
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ margin: 0 }}>
                Menyetujui,
                <br />
                Kepala Laboratorium
              </p>
              <div style={{ height: '54px' }} />
              <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
                {schoolSettings.labHeadName}
              </p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ margin: 0 }}>
                {todayStr}
                <br />
                Petugas Pemeriksa
              </p>
              <div style={{ height: '54px' }} />
              <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
                {doc.officerName}
              </p>
            </div>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginTop: '24px',
              fontSize: '9.5pt',
              pageBreakInside: 'avoid',
            }}
          >
            <div style={{ width: '42%', textAlign: 'center' }}>
              {doc.includePrincipalSignature !== false && (
                <>
                  <p style={{ margin: 0 }}>
                    Mengetahui,
                    <br />
                    Kepala {schoolSettings.schoolName}
                  </p>
                  <div style={{ height: '54px' }} />
                  <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
                    {schoolSettings.principalName}
                  </p>
                  {schoolSettings.principalNip && schoolSettings.principalNip !== '-' && (
                    <p style={{ margin: 0, fontSize: '8.5pt' }}>
                      NIP. {schoolSettings.principalNip}
                    </p>
                  )}
                </>
              )}
            </div>
            <div style={{ width: '42%', textAlign: 'center' }}>
              <p style={{ margin: 0 }}>
                {todayStr}
                <br />
                Petugas Pencetak,
              </p>
              <div style={{ height: '54px' }} />
              <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
                {doc.officerName}
              </p>
            </div>
          </div>
        )}

        <div className="print-running-footer">
          <span>
            {schoolSettings.schoolName} · Dicetak oleh {doc.officerName}
          </span>
          <span>Tanggal Cetak: {todayStr}</span>
        </div>
      </div>
    );
  }

  if (job.kind === 'berita-acara-item') {
    const { loan, officerName } = job;
    return (
      <div id="print-area" className="hidden bg-white text-black">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            borderBottom: '2px solid #0f172a',
            paddingBottom: '10px',
            marginBottom: '16px',
          }}
        >
          <SchoolCrest className="w-14 h-14 shrink-0" />
          <div>
            <div style={{ fontSize: '10pt', fontWeight: 700, color: '#1e3a8a' }}>
              {schoolSettings.schoolName.toUpperCase()}
            </div>
            <h1 style={{ fontSize: '14pt', fontWeight: 800, margin: 0 }}>
              BERITA ACARA PEMINJAMAN BARANG INVENTARIS
            </h1>
            <p style={{ fontSize: '9pt', margin: '2px 0 0 0' }}>
              Nomor Transaksi: <strong>{loan.transactionNo}</strong>
            </p>
          </div>
        </div>

        <p style={{ fontSize: '10pt', lineHeight: 1.6, marginBottom: '12px' }}>
          Pada hari ini, <strong>{formatIndoDateFull(loan.borrowDate)}</strong>, telah dilaksanakan
          serah terima peminjaman barang inventaris milik <strong>{schoolSettings.schoolName}</strong>{' '}
          dengan rincian sebagai berikut:
        </p>

        <table className="print-table">
          <tbody>
            <tr>
              <th style={{ width: '30%' }}>Nama Peminjam</th>
              <td>{loan.borrowerName}</td>
            </tr>
            <tr>
              <th>NIP / NIS</th>
              <td>{loan.borrowerIdNo || '-'}</td>
            </tr>
            <tr>
              <th>Jabatan / Kelas</th>
              <td>{loan.borrowerRole || '-'}</td>
            </tr>
            <tr>
              <th>Kode &amp; Nama Barang</th>
              <td>
                <strong>{loan.itemCode}</strong> — {loan.itemName}
              </td>
            </tr>
            <tr>
              <th>Jumlah Dipinjam</th>
              <td>{loan.qty} Unit</td>
            </tr>
            <tr>
              <th>Tanggal Peminjaman</th>
              <td>{formatIndoDateFull(loan.borrowDate)}</td>
            </tr>
            <tr>
              <th>Rencana Pengembalian</th>
              <td>{formatIndoDateFull(loan.plannedReturnDate)}</td>
            </tr>
            <tr>
              <th>Tanggal Pengembalian Aktual</th>
              <td>{loan.actualReturnDate ? formatIndoDateFull(loan.actualReturnDate) : '-'}</td>
            </tr>
            <tr>
              <th>Kondisi Sebelum Dipinjam</th>
              <td>{loan.conditionBefore}</td>
            </tr>
            <tr>
              <th>Kondisi Setelah Dikembalikan</th>
              <td>{loan.conditionAfter || '-'}</td>
            </tr>
            <tr>
              <th>Keperluan Peminjaman</th>
              <td>{loan.purpose}</td>
            </tr>
            <tr>
              <th>Status Peminjaman</th>
              <td>
                <strong>{loan.status}</strong>
              </td>
            </tr>
            <tr>
              <th>Catatan / Kerusakan</th>
              <td>{loan.damageNote || loan.notes || '-'}</td>
            </tr>
          </tbody>
        </table>

        <p style={{ fontSize: '9.5pt', lineHeight: 1.5, marginTop: '12px' }}>
          Peminjam bertanggung jawab penuh atas keutuhan dan keamanan barang selama masa peminjaman
          serta wajib mengembalikan barang sesuai jadwal yang telah disepakati.
        </p>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: '28px',
            fontSize: '9.5pt',
          }}
        >
          <div style={{ width: '42%', textAlign: 'center' }}>
            <p style={{ margin: 0 }}>
              Peminjam,
              <br />
              Yang Menerima Barang
            </p>
            <div style={{ height: '58px' }} />
            <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
              {loan.borrowerName}
            </p>
          </div>
          <div style={{ width: '42%', textAlign: 'center' }}>
            <p style={{ margin: 0 }}>
              {todayStr}
              <br />
              Petugas Yang Melayani,
            </p>
            <div style={{ height: '58px' }} />
            <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
              {loan.servedBy || officerName}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (job.kind === 'berita-acara-lab') {
    const { booking, officerName } = job;
    return (
      <div id="print-area" className="hidden bg-white text-black">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            borderBottom: '2px solid #0f172a',
            paddingBottom: '10px',
            marginBottom: '16px',
          }}
        >
          <SchoolCrest className="w-14 h-14 shrink-0" />
          <div>
            <div style={{ fontSize: '10pt', fontWeight: 700, color: '#1e3a8a' }}>
              {schoolSettings.schoolName.toUpperCase()}
            </div>
            <h1 style={{ fontSize: '14pt', fontWeight: 800, margin: 0 }}>
              BERITA ACARA PEMINJAMAN LABORATORIUM KOMPUTER
            </h1>
            <p style={{ fontSize: '9pt', margin: '2px 0 0 0' }}>
              Nomor Peminjaman: <strong>{booking.bookingNo}</strong>
            </p>
          </div>
        </div>

        <table className="print-table">
          <tbody>
            <tr>
              <th style={{ width: '32%' }}>Penanggung Jawab / Peminjam</th>
              <td>{booking.borrowerName}</td>
            </tr>
            <tr>
              <th>NIP / NIS</th>
              <td>{booking.borrowerIdNo || '-'}</td>
            </tr>
            <tr>
              <th>Jabatan / Kelas</th>
              <td>{booking.borrowerRole || '-'}</td>
            </tr>
            <tr>
              <th>Laboratorium Digunakan</th>
              <td>
                <strong>{booking.labName}</strong>
              </td>
            </tr>
            <tr>
              <th>Tanggal &amp; Jam Penggunaan</th>
              <td>
                {formatIndoDateFull(booking.useDate)} · Pukul {booking.startTime} – {booking.endTime} WIB
              </td>
            </tr>
            <tr>
              <th>Jumlah Peserta</th>
              <td>{booking.participantCount} Orang</td>
            </tr>
            <tr>
              <th>Mata Pelajaran / Kegiatan</th>
              <td>{booking.subjectOrActivity}</td>
            </tr>
            <tr>
              <th>Keperluan Penggunaan</th>
              <td>{booking.purpose}</td>
            </tr>
            <tr>
              <th>Status</th>
              <td>
                <strong>{booking.status}</strong>
              </td>
            </tr>
            <tr>
              <th>Catatan</th>
              <td>{booking.notes || '-'}</td>
            </tr>
          </tbody>
        </table>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: '28px',
            fontSize: '9.5pt',
          }}
        >
          <div style={{ width: '42%', textAlign: 'center' }}>
            <p style={{ margin: 0 }}>Penanggung Jawab Peminjaman,</p>
            <div style={{ height: '58px' }} />
            <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
              {booking.borrowerName}
            </p>
          </div>
          <div style={{ width: '42%', textAlign: 'center' }}>
            <p style={{ margin: 0 }}>
              {todayStr}
              <br />
              Petugas Laboratorium,
            </p>
            <div style={{ height: '58px' }} />
            <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
              {booking.approvedBy || officerName}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (job.kind === 'qr-labels') {
    return (
      <div id="print-area" className="hidden bg-white text-black">
        <div
          style={{
            borderBottom: '2px solid #0f172a',
            paddingBottom: '8px',
            marginBottom: '14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div>
            <h1 style={{ fontSize: '13pt', fontWeight: 800, margin: 0 }}>
              {schoolSettings.schoolName.toUpperCase()} — LABEL QR CODE INVENTARIS
            </h1>
            <p style={{ fontSize: '8.5pt', margin: 0, color: '#475569' }}>
              Tanggal Cetak: {todayStr} · Petugas: {job.officerName}
            </p>
          </div>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: '10px',
          }}
        >
          {job.items.map((item) => (
            <div
              key={item.id}
              style={{
                border: '1.5px solid #0f172a',
                borderRadius: '6px',
                padding: '8px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                pageBreakInside: 'avoid',
              }}
            >
              {qrMap[item.id] && (
                <img
                  src={qrMap[item.id]}
                  alt={`QR ${item.code}`}
                  style={{ width: '68px', height: '68px', flexShrink: 0 }}
                />
              )}
              <div style={{ fontSize: '7.5pt', lineHeight: 1.35, minWidth: 0 }}>
                <div style={{ fontWeight: 800, color: '#1e3a8a' }}>
                  {schoolSettings.schoolName}
                </div>
                <div style={{ fontWeight: 700, fontFamily: 'monospace' }}>{item.code}</div>
                <div style={{ fontWeight: 700, wordBreak: 'break-word' }}>{item.name}</div>
                <div style={{ color: '#334155' }}>{item.location}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Default: kind === 'inspection'
  return (
    <div id="print-area" className="hidden bg-white text-black">
      {job.sessions.map((sessionObj, idx) => {
        const metrics = computeSessionDeviceMetrics(sessionObj);
        const extras = sessionObj.extraDevices || [];
        return (
          <div key={`${sessionObj.sessionKey}_${idx}`} className={idx > 0 ? 'page-break' : ''}>
            <div style={{ marginBottom: '16px' }}>
              <div
                style={{
                  borderBottom: '2px solid #0f172a',
                  paddingBottom: '8px',
                  marginBottom: '10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <SchoolCrest className="w-11 h-11 shrink-0" />
                  <div>
                    <div style={{ fontSize: '8.5pt', fontWeight: 700, color: '#1e3a8a' }}>
                      {schoolSettings.schoolName.toUpperCase()}
                    </div>
                    <h1
                      style={{
                        fontSize: '13pt',
                        fontWeight: 800,
                        margin: 0,
                        letterSpacing: '0.3px',
                      }}
                    >
                      SISTEM PEMERIKSAAN LABORATORIUM KOMPUTER
                    </h1>
                    <p style={{ fontSize: '9pt', margin: '2px 0 0 0', color: '#334155' }}>
                      {job.isBlankChecklist
                        ? 'FORMULIR CHECKLIST PEMERIKSAAN MANUAL PERANGKAT KERAS'
                        : 'LAPORAN HASIL PEMERIKSAAN KELENGKAPAN & KONDISI PERANGKAT'}
                    </p>
                  </div>
                </div>
                <div style={{ textAlign: 'right', fontSize: '8.5pt' }}>
                  <strong>Semester {sessionObj.semester}</strong>
                  <br />
                  Status: {job.isBlankChecklist ? 'Checklist Kosong' : sessionObj.status}
                </div>
              </div>

              <table style={{ width: '100%', fontSize: '9pt', marginBottom: '8px', border: 'none' }}>
                <tbody>
                  <tr>
                    <td style={{ width: '18%', fontWeight: 'bold' }}>Nama Laboratorium</td>
                    <td style={{ width: '32%' }}>: {sessionObj.labName}</td>
                    <td style={{ width: '18%', fontWeight: 'bold' }}>Hari / Tanggal</td>
                    <td style={{ width: '32%' }}>: {formatIndoDateFull(sessionObj.date)}</td>
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 'bold' }}>Petugas Pemeriksa</td>
                    <td>
                      :{' '}
                      {job.isBlankChecklist
                        ? '........................................'
                        : sessionObj.officer}
                    </td>
                    <td style={{ fontWeight: 'bold' }}>Total Perangkat</td>
                    <td>: {metrics.totalDevices} Unit ({sessionObj.pcs.length} PC + {extras.length} Pendukung)</td>
                  </tr>
                </tbody>
              </table>

              {/* Required 6-metric inspection summary grid */}
              {!job.isBlankChecklist && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                    gap: '6px',
                    marginBottom: '10px',
                    fontSize: '8pt',
                  }}
                >
                  <div style={{ border: '1px solid #94a3b8', padding: '4px 6px', backgroundColor: '#f8fafc' }}>
                    <div style={{ color: '#475569', fontWeight: 700 }}>Total Perangkat</div>
                    <div style={{ fontSize: '10pt', fontWeight: 800 }}>{metrics.totalDevices}</div>
                  </div>
                  <div style={{ border: '1px solid #94a3b8', padding: '4px 6px', backgroundColor: '#f8fafc' }}>
                    <div style={{ color: '#1d4ed8', fontWeight: 700 }}>Diperiksa</div>
                    <div style={{ fontSize: '10pt', fontWeight: 800 }}>{metrics.inspectedCount}</div>
                  </div>
                  <div style={{ border: '1px solid #94a3b8', padding: '4px 6px', backgroundColor: '#f0fdf4' }}>
                    <div style={{ color: '#15803d', fontWeight: 700 }}>Kondisi Baik</div>
                    <div style={{ fontSize: '10pt', fontWeight: 800 }}>{metrics.baikCount}</div>
                  </div>
                  <div style={{ border: '1px solid #94a3b8', padding: '4px 6px', backgroundColor: '#fffbeb' }}>
                    <div style={{ color: '#b45309', fontWeight: 700 }}>Rusak Ringan</div>
                    <div style={{ fontSize: '10pt', fontWeight: 800 }}>{metrics.rusakRinganCount}</div>
                  </div>
                  <div style={{ border: '1px solid #94a3b8', padding: '4px 6px', backgroundColor: '#fef2f2' }}>
                    <div style={{ color: '#b91c1c', fontWeight: 700 }}>Rusak Berat</div>
                    <div style={{ fontSize: '10pt', fontWeight: 800 }}>{metrics.rusakBeratCount}</div>
                  </div>
                  <div style={{ border: '1px solid #94a3b8', padding: '4px 6px', backgroundColor: '#f8fafc' }}>
                    <div style={{ color: '#475569', fontWeight: 700 }}>Belum Diperiksa</div>
                    <div style={{ fontSize: '10pt', fontWeight: 800 }}>{metrics.belumDiperiksaCount}</div>
                  </div>
                </div>
              )}

              <table className="print-table">
                <thead>
                  <tr>
                    <th style={{ width: '26px', textAlign: 'center' }}>No</th>
                    <th style={{ width: '90px' }}>No. PC / Kode</th>
                    <th style={{ width: '72px' }}>Status</th>
                    <th style={{ width: '68px' }}>Hasil</th>
                    {COMPONENTS.map((c) => (
                      <th key={c.id} style={{ textAlign: 'center' }}>
                        {c.short}
                      </th>
                    ))}
                    <th>Catatan Kerusakan</th>
                  </tr>
                </thead>
                <tbody>
                  {sessionObj.pcs.map((pc, pcIdx) => {
                    const condResult = resolvePCCheckCondition(pc, sessionObj.status);
                    return (
                      <tr key={pc.unitId || pc.pcNumber}>
                        <td style={{ textAlign: 'center' }}>{pcIdx + 1}</td>
                        <td style={{ fontWeight: 'bold' }}>
                          {pc.pcNumber}
                          {pc.inventoryCode ? (
                            <div style={{ fontSize: '7pt', fontWeight: 'normal', fontFamily: 'monospace' }}>
                              {pc.inventoryCode}
                            </div>
                          ) : null}
                        </td>
                        <td>{pc.unitStatus || 'Aktif'}</td>
                        <td style={{ fontWeight: 'bold' }}>
                          {job.isBlankChecklist ? '[  ]' : condResult}
                        </td>
                        {COMPONENTS.map((c) => {
                          if (job.isBlankChecklist) {
                            return (
                              <td key={c.id} style={{ textAlign: 'center' }}>
                                [ &nbsp; ]
                              </td>
                            );
                          }
                          const val = pc.components[c.id] || 'Baik';
                          const shortVal = COND_SHORT_MAP[val] || val;
                          const isIssue = val !== 'Baik';
                          return (
                            <td
                              key={c.id}
                              style={{
                                textAlign: 'center',
                                fontWeight: isIssue ? 'bold' : 'normal',
                                color: isIssue ? '#b91c1c' : '#000000',
                              }}
                            >
                              {shortVal}
                            </td>
                          );
                        })}
                        <td>{job.isBlankChecklist ? '' : pc.note || '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {extras.length > 0 && (
                <div style={{ marginTop: '10px' }}>
                  <div style={{ fontSize: '9pt', fontWeight: 800, marginBottom: '4px' }}>
                    PERANGKAT PENDUKUNG &amp; NON-PC LABORATORIUM
                  </div>
                  <table className="print-table">
                    <thead>
                      <tr>
                        <th style={{ width: '28px', textAlign: 'center' }}>No</th>
                        <th style={{ width: '105px' }}>Kode Inventaris</th>
                        <th>Nama Perangkat</th>
                        <th style={{ width: '90px' }}>Jenis</th>
                        <th style={{ width: '95px' }}>Status Unit</th>
                        <th style={{ width: '95px' }}>Kondisi</th>
                        <th>Catatan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {extras.map((ext, eIdx) => (
                        <tr key={ext.unitId}>
                          <td style={{ textAlign: 'center' }}>{eIdx + 1}</td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 'bold' }}>
                            {ext.inventoryCode}
                          </td>
                          <td>{ext.deviceName}</td>
                          <td>{ext.deviceType}</td>
                          <td>{ext.unitStatus}</td>
                          <td style={{ fontWeight: 'bold' }}>
                            {job.isBlankChecklist ? '[  ]' : ext.condition}
                          </td>
                          <td>{job.isBlankChecklist ? '' : ext.note || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div
                style={{
                  border: '1px solid #1e293b',
                  padding: '6px 8px',
                  fontSize: '8.5pt',
                  marginTop: '10px',
                  marginBottom: '14px',
                }}
              >
                <strong>Catatan Umum Laboratorium:</strong>{' '}
                {job.isBlankChecklist ? (
                  <>
                    <br />
                    <br />
                  </>
                ) : (
                  sessionObj.generalNotes || 'Tidak ada catatan tambahan.'
                )}
              </div>

              {/* 3-Column Official Signature Block */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                  gap: '16px',
                  marginTop: '18px',
                  fontSize: '9pt',
                  pageBreakInside: 'avoid',
                }}
              >
                <div style={{ textAlign: 'center' }}>
                  <p style={{ margin: 0 }}>
                    Mengetahui,
                    <br />
                    Kepala Sekolah
                  </p>
                  <div style={{ height: '48px' }} />
                  <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
                    {schoolSettings.principalName}
                  </p>
                  {schoolSettings.principalNip && schoolSettings.principalNip !== '-' && (
                    <p style={{ margin: 0, fontSize: '8pt' }}>NIP. {schoolSettings.principalNip}</p>
                  )}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <p style={{ margin: 0 }}>
                    Menyetujui,
                    <br />
                    Kepala Laboratorium
                  </p>
                  <div style={{ height: '48px' }} />
                  <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
                    {schoolSettings.labHeadName}
                  </p>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <p style={{ margin: 0 }}>
                    {formatIndoDateFull(sessionObj.date)}
                    <br />
                    Petugas Pemeriksa
                  </p>
                  <div style={{ height: '48px' }} />
                  <p style={{ margin: 0, fontWeight: 'bold', textDecoration: 'underline' }}>
                    {job.isBlankChecklist
                      ? '........................................'
                      : sessionObj.officer}
                  </p>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
