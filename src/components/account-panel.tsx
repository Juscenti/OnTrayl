import { H, P, Panel } from './kit';

/** Account and log out. Filled in by the auth step. */
export function AccountPanel() {
  return (
    <Panel>
      <H>Account</H>
      <P dim>Signed in on this phone.</P>
    </Panel>
  );
}
