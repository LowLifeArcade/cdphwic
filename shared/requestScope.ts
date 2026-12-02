import type { RequestRecord, RequestScope, SessionUser } from './domain';

export type RequestViewIdentity='admin'|'agency'|'internal';

export function requestUserMatchesIdentity(user:SessionUser|undefined,identity:RequestViewIdentity):boolean {
    if(!user)return false;
    if(identity==='admin')return user.role==='admin';
    if(user.role==='admin')return false;
    return user.memberType===identity;
}

export function canAccessAdminFeatures(user: SessionUser): boolean {
    return user.role === 'admin';
}

export function filterRequestsByScope(
    requests: RequestRecord[],
    user: SessionUser,
    scope: RequestScope = 'all',
    filters: { agencyId?: number; repId?: number } = {},
): RequestRecord[] {
    let scoped = requests;

    if (user.role !== 'admin') {
        if (user.memberType === 'agency') {
            if (!user.agencyId) return [];
            scoped = scoped.filter((request) => request.agencyId === user.agencyId);
        }

        if (user.memberType === 'internal' && user.handledAgencyIds) {
            scoped = scoped.filter((request) => user.handledAgencyIds?.includes(request.agencyId));
        }

        if (scope === 'mine' && user.memberType === 'internal') {
            scoped = scoped.filter((request) => user.handledRepIds?.includes(request.agencyMemberId));
        }
    } else if (scope === 'mine' && user.internalMemberId) {
        scoped = scoped.filter((request) => request.assignedInternalMemberId === user.internalMemberId);
    }

    if (filters.agencyId) {
        scoped = scoped.filter((request) => request.agencyId === filters.agencyId);
    }

    if (filters.repId) {
        scoped = scoped.filter((request) => request.agencyMemberId === filters.repId);
    }

    return scoped;
}
