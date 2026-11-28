// Device calls for the final join. The core supplies the prior Vision seal and
// checks the observed challenge answer. Neither can be inferred by a window.
import type { BuildPackage, ChallengePoint, PackageActivity, PackageMessagePage, Revision } from '../../../core/proto/protocol.ts';

export type ActivitySummary = Omit<PackageActivity,'messages'> & { message_counts: Record<string,number> };
export type SurfaceCalls = {
  'package.summary': {args:{project_id:string;cursor:string|null}; result:ActivitySummary & {next:string|null}};
  'package.messages': {args:{project_id:string; package:string; after:number|null}; result:PackageMessagePage};
  'package.build': {args:Pick<BuildPackage,'project_id'|'package'|'attempt'> | BuildPackage; result:string};
  'plan.restore': {args:{project_id:string; at:string; change_rev:number; if_rev:number}; result:Revision};
  'challenge.revise': {args:{project_id:string; part:string; point:string;
    expected:ChallengePoint['resolution']; resolution:Exclude<ChallengePoint['resolution'],{state:'tried'}>}; result:Revision};
};
