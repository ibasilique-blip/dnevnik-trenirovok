// Each plate represents a position in the rotating block. Draw the nearest last.
export function Plates({current, count}: {current:number; count:number}) {
  const n = Math.max(1, count);
  const step = n > 1 ? 186 / (n-1) : 0;
  return <svg aria-hidden="true" className="plates" viewBox="0 0 430 296" fill="none">
    <g transform="translate(215 148) rotate(-19)">
    {Array.from({length:n},(_,k) => {
      const i = n-1-k;
      const hot = i === current;
      const edge = hot ? "#a2e6e0" : "#878f8e";
      const body = hot ? "var(--accent)" : "#272d2c";
      const rim = hot ? "#306c6c" : "#191c1c";
      const groove = hot ? "#2f7675" : "#565f5e";
      return <g key={i} transform={"translate("+((i-(n-1)/2)*step-8)+" 0)"}>
        <g transform="skewY(18)">
          <path className="plate-tone" d="M0 -108h19a71 108 0 0 1 0 216H0a71 108 0 0 1 0-216Z" fill={rim} stroke={edge} strokeWidth="1.4"/>
          <path d="M14 -108a71 108 0 0 1 0 216" stroke={hot?"#509b98":"#454c4b"}/>
          <ellipse className="plate-tone" rx="71" ry="108" fill={body} stroke={edge} strokeWidth="1.5"/>
          <ellipse rx="65" ry="99" stroke={groove} strokeWidth="1.2"/>
          <ellipse rx="63.5" ry="96.5" stroke={hot?"#92dfd9":"#393e3e"} />
          <ellipse rx="30" ry="45.6" stroke={groove}/>
          <ellipse rx="27" ry="41" stroke={hot?"#92dfd9":"#484e4d"}/>
          <ellipse rx="15.8" ry="24" stroke={edge} strokeWidth="2" fill={rim}/>
          <path d="M5 -22a16 24 0 0 1 0 44A16 24 0 0 1 5 -22Z" fill="var(--bg)"/>
          <g transform="scale(.657 1)" stroke={groove} strokeWidth="1.3">
            {[0,90,180,270].map(a=><path key={a} transform={"rotate("+a+")"} d="M0 -96v8"/>)}
          </g>
        </g>
      </g>;
    })}
    </g>
  </svg>;
}
