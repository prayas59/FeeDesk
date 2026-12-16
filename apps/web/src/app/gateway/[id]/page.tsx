import { Workspace } from '../../../components/workspace';
export default async function GatewayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <Workspace section={['gateway', id]} />;
}
