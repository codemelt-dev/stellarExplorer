import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Address } from "@/components/stellar/Address";
import { PageHead } from "@/components/me/PageHead";
import { CardHead, Row, Rows } from "@/components/me/Rows";
import { SignedOut } from "@/components/me/SignedOut";
import { getViewer } from "@/lib/account/account";
import { sections } from "@/lib/account/nav";

const none = "font-normal text-dim";

export default async function SettingsPage() {
  const viewer = await getViewer();
  if (!viewer) return <SignedOut section={sections.settings} title="Sign in to change your settings" />;

  return (
    <>
      <PageHead title="Settings" about="Your details and the ways you sign in." />

      <Card className="gap-0 p-0">
        <CardHead title="Profile" />
        <Rows>
          <Row label="Name" action={<Edit />}>
            {viewer.name}
          </Row>
          <Row label="Email" action={<Edit label={viewer.email ? "Change" : "Add"} />}>
            {viewer.email ?? <span className={none}>None</span>}
          </Row>
        </Rows>
      </Card>

      <Card className="gap-0 p-0">
        <CardHead title="Sign-in" about="Use either one. A linked wallet signs you in without a password." />
        <Rows>
          <Row label="Password" action={<Edit label="Change" />}>
            <span className="font-mono tracking-widest text-dim">••••••••</span>
          </Row>
          <Row label="Wallet" action={<Edit label={viewer.wallet ? "Unlink" : "Link a wallet"} />}>
            {viewer.wallet ? <Address address={viewer.wallet} chars={6} /> : <span className={none}>None linked</span>}
          </Row>
        </Rows>
      </Card>

      <Card className="gap-0 p-0">
        <CardHead title="Delete account" />
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <p className="max-w-xl text-sm text-dim">
            Removes your watch list, alert rules, name tags, notes and API keys. This can&apos;t be undone.
          </p>
          <Button variant="destructive" size="sm">
            Delete my account
          </Button>
        </div>
      </Card>
    </>
  );
}

function Edit({ label = "Edit" }: { label?: string }) {
  return (
    <Button variant="outline" size="sm">
      {label}
    </Button>
  );
}
