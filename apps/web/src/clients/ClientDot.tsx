import type { Client } from '@cutroom/core';
import css from './clients.module.css';

/** The colour of a client. The name always stands beside it. */
export const ClientDot = ({ client }: { client: Pick<Client, 'color'> }) => <i className={css.dot} style={{ background: `var(--label-${client.color})` }} aria-hidden />;
