import type {ShipmentIssueEvent,ShipmentIssueEventAction} from './domain';

type ShipmentIssue=NonNullable<NonNullable<import('./domain').RequestRecord['shipments']>[number]['issue']>;

export function appendShipmentIssueEvent(
    issue:ShipmentIssue,
    action:ShipmentIssueEventAction,
    actorSide:'agency'|'reviewer',
    createdAt:string,
):ShipmentIssue {
    const event:ShipmentIssueEvent={id:crypto.randomUUID(),action,actorSide,issueType:issue.type,createdAt};
    return {...issue,events:[...(issue.events??[]),event]};
}
