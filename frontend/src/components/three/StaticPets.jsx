/** Flat illustration of the hero pair. Used while 3D loads and wherever 3D is not appropriate. */
export default function StaticPets({ className = '' }) {
  return (
    <svg viewBox="0 0 520 440" role="img" aria-label="Illustration of a dog and a cat sitting together" className={className}>
      <ellipse cx="260" cy="372" rx="230" ry="46" fill="#B7CDB7" stroke="#D6B56D" strokeWidth="5" />
      <g>{/* dog */}
        <ellipse cx="170" cy="318" rx="76" ry="64" fill="#D8A55F" />
        <ellipse cx="170" cy="318" rx="34" ry="40" fill="#F6EFDC" />
        <ellipse cx="108" cy="214" rx="26" ry="50" fill="#B67F3F" transform="rotate(14 108 214)" />
        <ellipse cx="232" cy="214" rx="26" ry="50" fill="#B67F3F" transform="rotate(-14 232 214)" />
        <circle cx="170" cy="216" r="70" fill="#D8A55F" />
        <ellipse cx="170" cy="244" rx="38" ry="28" fill="#F6EFDC" />
        <ellipse cx="170" cy="230" rx="11" ry="8" fill="#202824" />
        <circle cx="144" cy="200" r="8" fill="#202824" /><circle cx="196" cy="200" r="8" fill="#202824" />
        <path d="M118 272q52 26 104 0" fill="none" stroke="#123C32" strokeWidth="12" strokeLinecap="round" />
        <circle cx="170" cy="290" r="9" fill="#D6B56D" />
      </g>
      <g>{/* cat */}
        <path d="M430 330q58-6 44-84" fill="none" stroke="#A9B8AE" strokeWidth="22" strokeLinecap="round" />
        <ellipse cx="352" cy="322" rx="66" ry="58" fill="#F1EBDD" />
        <polygon points="296,170 322,120 346,176" fill="#A9B8AE" /><polygon points="408,170 382,120 358,176" fill="#A9B8AE" />
        <ellipse cx="352" cy="214" rx="68" ry="58" fill="#F1EBDD" />
        <ellipse cx="328" cy="208" rx="9" ry="12" fill="#D6B56D" /><ellipse cx="376" cy="208" rx="9" ry="12" fill="#D6B56D" />
        <ellipse cx="328" cy="208" rx="3" ry="9" fill="#202824" /><ellipse cx="376" cy="208" rx="3" ry="9" fill="#202824" />
        <ellipse cx="352" cy="232" rx="6" ry="4" fill="#E9A9A0" />
        <path d="M296 270q56 22 112 0" fill="none" stroke="#D6B56D" strokeWidth="9" strokeLinecap="round" />
      </g>
    </svg>
  );
}
