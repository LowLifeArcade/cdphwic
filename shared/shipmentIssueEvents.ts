import type {ShipmentIssueEvent,ShipmentIssueEventAction} from './domain';

type ShipmentIssue=NonNullable<NonNullable<import('./domain').RequestRecord['shipments']>[number]['issue']>;

export function appendShipmentIssueEvent(
    issue:ShipmentIssue,
    action:ShipmentIssueEventAction,
    actorSide:'agency'|'reviewer',
    createdAt:string,
    details=issue.notes,
):ShipmentIssue {
    const event:ShipmentIssueEvent={id:crypto.randomUUID(),action,actorSide,issueType:issue.type,createdAt,...(details?.trim()?{details:details.trim()}:{})};
    return {...issue,events:[...(issue.events??[]),event]};
}
