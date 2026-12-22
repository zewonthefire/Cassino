import { RANK, SUIT, SUIT_SYMBOLS as SUITS, cardName } from '@kassino/engine';

export interface CardProps {
  id?: number;
  faceDown?: boolean;
  small?: boolean;
  selected?: boolean;
  /** Can be tapped now. */
  active?: boolean;
  /** Part of the move under the pointer. */
  glow?: boolean;
  /** Just played. */
  fresh?: boolean;
  onClick?: () => void;
  style?: React.CSSProperties;
  label?: string;
  /** Drop target key for drag and drop (L:<card>, P:<card>). */
  drop?: string;
  /** Highlight as the current drop target. */
  over?: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
  /** Leave out of the card motion (the drag ghost). */
  still?: boolean;
}

const rankLabel = (r: number) => (r === 1 ? 'A' : String(r));

export function Card({ id, faceDown, small, selected, active, glow, fresh, onClick, style, label, drop, over, onPointerDown, still }: CardProps) {
  const cls = ['card', small && 'small', faceDown && 'back', selected && 'selected', active && 'active', glow && 'glow', fresh && 'fresh', over && 'over', onPointerDown && 'draggable']
    .filter(Boolean)
    .join(' ');
  if (faceDown || id === undefined) return <div className={cls} style={style} aria-hidden="true" data-back={still ? undefined : ''} />;
  const track = still ? undefined : id;
  const suit = SUIT[id];
  const r = rankLabel(RANK[id]);
  const content = (
    <>
      <span className="corner">
        <span className="rank">{r}</span>
        <span className="suit">{SUITS[suit]}</span>
      </span>
      <span className="pip">{SUITS[suit]}</span>
      <span className="corner bottom">
        <span className="rank">{r}</span>
        <span className="suit">{SUITS[suit]}</span>
      </span>
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        className={`${cls} s${suit}`}
        style={style}
        onClick={onClick}
        onPointerDown={onPointerDown}
        data-drop={drop}
        data-card={track}
        aria-pressed={selected}
        aria-label={label ?? cardName(id)}
      >
        {content}
      </button>
    );
  }
  return (
    <div className={`${cls} s${suit}`} style={style} data-drop={drop} data-card={track} role="img" aria-label={label ?? cardName(id)}>
      {content}
    </div>
  );
}
