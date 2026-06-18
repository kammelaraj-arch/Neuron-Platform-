'use client';
import { ConnectStep } from '@/components/family/steps/ConnectStep';
export default function ConnectionsPage() {
  return <div><h1 className="fam-h1">Connected accounts</h1><p className="fam-lead">Connect your drive and email so Anvaya can organise your documents.</p><ConnectStep /></div>;
}
