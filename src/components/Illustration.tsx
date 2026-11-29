/** Angled campus facade matching the faculty dashboard's mobile reference. */
export function FacultyBuildingIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 180 180" className={className} aria-hidden="true" fill="none">
      <path d="m28 79 105-51 40 15-109 53-36-17Z" fill="#FFFFFF" />
      <path d="m28 79 36 17v84H28V79Z" fill="#AFC6FF" />
      <path d="m64 96 109-53v137H64V96Z" fill="#DBE7FF" />
      <path d="m19 84 113-57 48 16v9l-47-15L19 94V84Z" fill="#FFFFFF" />
      <path d="m41 70 76-38 20-16 23 10-4 16-115 54V70Z" fill="#EAF0FF" />
      <path d="m117 32 20-16 23 10-24 9-19-3Z" fill="#FFFFFF" />
      {[0, 1, 2].map(row => <g key={row}>
        {[[77, 100], [108, 85], [141, 69]].map(([x, y]) => <path key={x} d={`m${x} ${y + row * 30} 17-8v19l-17 8v-19Z`} fill={x === 141 ? '#2148DB' : '#3B66F0'} />)}
      </g>)}
      <path d="m64 126 109-53v6L64 132v-6Zm0 31 109-53v6L64 163v-6Z" fill="#FFFFFF" />
      <path d="m38 108 13 6v17l-13-6v-17Zm0 35 13 6v17l-13-6v-17Z" fill="#3B66F0" />
      <path d="m131 163 15-7v24h-15v-17Z" fill="#2148DB" />
      <path d="M151 15v-9" stroke="#DBE7FF" strokeWidth="2" />
      <path d="M152 6h14l-3 4 3 4h-14V6Z" fill="#F2B93B" />
    </svg>
  )
}

/** Minimal flat university-building illustration (white / light blue / subtle yellow). */
export function BuildingIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 220 160" className={className} aria-hidden="true" fill="none">
      <path d="M17 144h188" stroke="#AFC6FF" strokeWidth="3" strokeLinecap="round" />
      <path d="M31 81h39v59H31zM154 81h35v59h-35z" fill="#AFC6FF" />
      <path d="M27 77h48v6H27zM150 77h43v6h-43z" fill="#E0E9FF" />
      {[40, 55, 162, 177].map(x => <path key={x} d={`M${x} 92h7v12h-7zM${x} 113h7v12h-7z`} fill="#3B66F0" />)}
      <path d="M70 54h84v86H70z" fill="#DCE6FF" />
      <path d="m61 55 51-30 51 30H61Z" fill="#FFF" />
      <path d="m83 49 29-17 29 17H83Z" fill="#AFC6FF" />
      <circle cx="112" cy="43" r="5" fill="#F2B93B" />
      <path d="M66 58h92v8H66z" fill="#FFF" />
      {[76, 96, 120, 140].map(x => <g key={x}><path d={`M${x} 70h8v61h-8z`} fill="#FFF" /><path d={`M${x - 2} 68h12v4h-12zM${x - 2} 130h12v4h-12z`} fill="#EDF2FF" /></g>)}
      <path d="M105 114a7 7 0 0 1 14 0v22h-14z" fill="#2148DB" />
      <path d="M64 135h96v5H64zM59 140h106v5H59z" fill="#FFF" />
      <path d="M112 25V8" stroke="#E0E9FF" strokeWidth="2" />
      <path d="M113 8h17l-4 5 4 5h-17V8Z" fill="#F2B93B" />
      <path d="M23 141v-17M198 141v-22" stroke="#AFC6FF" strokeWidth="3" />
      <path d="M23 109c-13 10-13 23 0 23s13-13 0-23ZM198 104c-14 12-14 27 0 27s14-15 0-27Z" fill="#8FAEFF" />
    </svg>
  )
}
