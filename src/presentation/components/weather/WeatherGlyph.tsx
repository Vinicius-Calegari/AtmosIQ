/** Small filled weather drawings, built from the same few shapes. */
const CLOUD = 'M9.2 25.5a6.2 6.2 0 0 1-.5-12.4 8.4 8.4 0 0 1 16-1.6 7 7 0 0 1-.7 14Z';

export function WeatherGlyph({ icon, size = 40 }: { icon: string; size?: number }) {
  const code = icon.slice(0, 2);
  const night = icon.endsWith('n');
  const wet = ['09', '10', '11', '13'].includes(code);
  const heavy = ['04', '09', '11'].includes(code);
  const star = night
    ? <path className="glyph__moon" d="M20.5 4.2a9 9 0 1 0 7.6 13.4A9.5 9.5 0 0 1 20.5 4.2Z" />
    : <circle className="glyph__sun" cx="20" cy="11.5" r="7.5" />;

  return (
    <svg className="glyph" viewBox="0 0 34 34" width={size} height={size} aria-hidden="true">
      {code === '01' && (night
        ? <path className="glyph__moon" d="M18.5 6.5a10.5 10.5 0 1 0 9 15.6 11 11 0 0 1-9-15.6Z" />
        : <circle className="glyph__sun" cx="17" cy="17" r="10" />)}
      {['02', '03'].includes(code) && star}
      {code === '10' && <g transform="translate(4.5 -2.5)">{star}</g>}
      {code === '02' && <path className="glyph__cloud" d={CLOUD} transform="translate(1 9) scale(.68)" />}
      {code !== '01' && code !== '02' && code !== '50' && (
        <path className={heavy ? 'glyph__cloud is-heavy' : 'glyph__cloud'} d={CLOUD} transform={wet ? 'translate(1.5 -2) scale(.94)' : 'translate(1 3) scale(.94)'} />
      )}
      {['09', '10'].includes(code) && (
        <path className="glyph__rain" d={code === '09' ? 'M11 25.5l-2 5M17.5 25.5l-2 5M24 25.5l-2 5' : 'M13.5 25.5l-1.4 3.6M21 25.5l-1.4 3.6'} />
      )}
      {code === '11' && <path className="glyph__bolt" d="M18.5 20.5l-5 6.6h3.6l-1.6 5 5.6-7h-3.8l2.4-4.6Z" />}
      {code === '13' && <path className="glyph__rain is-snow" d="M11 27.5v.01M17 30.5v.01M23 27.5v.01" />}
      {code === '50' && <path className="glyph__fog" d="M6 11h17M10 17h19M5 23h15M24 23h4" />}
    </svg>
  );
}
