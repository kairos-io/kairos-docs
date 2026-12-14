import React from 'react';
import styles from './styles.module.css';

export interface Stage {
  /** Short mono label above the name, for example the step or the actor. */
  label: string;
  /** What happens or who does it, in a few words. */
  title: React.ReactNode;
  /** One short sentence. */
  detail?: React.ReactNode;
}

/**
 * A left-to-right sequence of stages, drawn the way the Kairos design system
 * draws its lifecycle diagram: a slanted tile per stage in the logo's tile
 * tones (light, mid, orange, then ink), a mono label, a bold name and one
 * line of detail. It is an ordered list, so it reads in order without CSS,
 * and it stacks to one column on narrow screens.
 */
export default function StageFlow({
  stages,
  caption,
}: {
  stages: Stage[];
  caption?: React.ReactNode;
}): React.ReactElement {
  return (
    <figure className={styles.figure}>
      <ol
        className={styles.flow}
        style={{'--stage-count': stages.length} as React.CSSProperties}>
        {stages.map((s, i) => (
          <li key={i} className={styles.stage}>
            <span
              aria-hidden="true"
              className={styles.tile}
              data-tone={i % 4}
            />
            <span className={styles.label}>{s.label}</span>
            <span className={styles.title}>{s.title}</span>
            {s.detail && <span className={styles.detail}>{s.detail}</span>}
          </li>
        ))}
      </ol>
      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}
    </figure>
  );
}
