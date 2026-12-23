/* eslint-disable @next/next/no-img-element */
import { ImageResponse } from 'next/og';
import { queryOne } from '@/lib/db';
import { accentOf, fmtDate } from '@/lib/format';
import { imageDataUrl, ogFonts } from '@/lib/og';

// Facebook-т тоглолтын линк тавихад гарах карт: хоёр багийн лого, оноо (эсвэл VS + цаг), лиг, огноо.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Тоглолтын дүн — Lig.MN';

type Row = {
  status: string; home_score: number; away_score: number; match_datetime: string; arena_name: string | null;
  lg_name: string; sname: string; primary_color: string | null; lg_logo: string | null;
  ht: string; hl: string | null; at: string; al: string | null;
};

const nameSize = (s: string) => (s.length > 24 ? 28 : s.length > 16 ? 34 : s.length > 11 ? 40 : 46);

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await queryOne<Row>(
    `SELECT m.status, m.home_score, m.away_score, m.match_datetime, m.arena_name,
            l.name AS lg_name, s.name AS sname, l.primary_color, l.logo AS lg_logo,
            ht.name AS ht, ht.logo_path AS hl, at2.name AS at, at2.logo_path AS al
     FROM matches m
     JOIN seasons s ON s.id = m.season_id
     JOIN leagues l ON l.id = s.league_id
     JOIN season_teams hst ON hst.id = m.home_season_team_id
     JOIN season_teams ast2 ON ast2.id = m.away_season_team_id
     JOIN teams ht ON ht.id = hst.team_id
     JOIN teams at2 ON at2.id = ast2.team_id
     WHERE m.id = ?`,
    [parseInt(id, 10) || 0],
  );

  const fonts = await ogFonts();
  const accent = accentOf(m?.primary_color);
  const headers = { 'Cache-Control': 'public, max-age=600, s-maxage=600' };

  if (!m) {
    return new ImageResponse(
      (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0b0f1a', color: '#fff', fontFamily: 'Manrope', fontSize: 96 }}>
          LIG.MN
        </div>
      ),
      { ...size, fonts, headers },
    );
  }

  const [hLogo, aLogo, lgLogo] = await Promise.all([imageDataUrl(m.hl), imageDataUrl(m.al), imageDataUrl(m.lg_logo, 160)]);
  const played = m.status === 'finished' || m.status === 'live';
  const homeWin = m.status === 'finished' && m.home_score > m.away_score;
  const awayWin = m.status === 'finished' && m.away_score > m.home_score;

  const team = (name: string, logo: string | null) => (
    <div style={{ width: 380, height: 370, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start' }}>
      <div
        style={{
          width: 240, height: 240, borderRadius: 40, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
          border: `6px solid ${accent}`, boxShadow: '0 18px 40px rgba(0,0,0,.55)',
        }}
      >
        {logo ? (
          <img src={logo} width={196} height={196} style={{ objectFit: 'contain' }} />
        ) : (
          <div style={{ fontFamily: 'Manrope', fontSize: 84, color: '#1a2035' }}>{name.slice(0, 2).toUpperCase()}</div>
        )}
      </div>
      <div style={{ marginTop: 26, fontFamily: 'Manrope', fontSize: nameSize(name), color: '#fff', textAlign: 'center', lineHeight: 1.1, maxWidth: 380 }}>
        {name.toUpperCase()}
      </div>
    </div>
  );

  // Төв хэсгийг логоны (240px) голтой тэгшилнэ — нэр 2 мөр болсон ч лого хөдлөхгүй
  const centerBox = (child: React.ReactNode) => (
    <div style={{ width: 380, height: 370, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{child}</div>
    </div>
  );

  const center = played ? (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div
        style={{
          display: 'flex', fontFamily: 'Oswald', fontSize: 30, letterSpacing: 6, padding: '4px 22px', borderRadius: 8,
          background: m.status === 'live' ? '#e5322d' : accent, color: '#fff',
        }}
      >
        {m.status === 'live' ? 'LIVE' : 'FINAL'}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', marginTop: 10, fontFamily: 'Oswald', fontSize: 150, lineHeight: 1 }}>
        <span style={{ color: awayWin ? '#8a93a8' : '#fff' }}>{m.home_score}</span>
        <span style={{ color: accent, fontSize: 110, margin: '0 14px', marginTop: -12 }}>:</span>
        <span style={{ color: homeWin ? '#8a93a8' : '#fff' }}>{m.away_score}</span>
      </div>
    </div>
  ) : (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ display: 'flex', fontFamily: 'Manrope', fontSize: 150, color: '#fff', lineHeight: 1 }}>VS</div>
      <div style={{ display: 'flex', marginTop: 16, fontFamily: 'Oswald', fontSize: 54, color: accent }}>{fmtDate(m.match_datetime, 'H:i')}</div>
    </div>
  );

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
          background: `radial-gradient(ellipse at 50% 40%, #1d2742 0%, #0e1322 60%, #070a12 100%)`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '30px 44px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {lgLogo ? <img src={lgLogo} width={78} height={78} style={{ borderRadius: 39, background: '#fff', marginRight: 18 }} /> : null}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontFamily: 'Manrope', fontSize: 34, color: '#fff' }}>{m.lg_name.toUpperCase()}</div>
              <div style={{ fontFamily: 'Oswald', fontSize: 24, color: accent, letterSpacing: 3 }}>{m.sname}</div>
            </div>
          </div>
          <div style={{ display: 'flex', fontFamily: 'Manrope', fontSize: 38, color: '#fff' }}>
            LIG<span style={{ color: accent }}>.MN</span>
          </div>
        </div>

        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '24px 30px 0' }}>
          {team(m.ht, hLogo)}
          {centerBox(center)}
          {team(m.at, aLogo)}
        </div>

        <div
          style={{
            height: 74, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0a0e19',
            borderTop: `5px solid ${accent}`, fontFamily: 'Oswald', fontSize: 32, color: '#fff', letterSpacing: 3,
          }}
        >
          {fmtDate(m.match_datetime, 'Y.m.d') + (m.arena_name ? ' · ' + m.arena_name : '')}
        </div>
      </div>
    ),
    { ...size, fonts, headers },
  );
}
