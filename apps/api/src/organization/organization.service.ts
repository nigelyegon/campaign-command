
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  OrganizationMembershipStatus,
  OrganizationRole,
  Prisma,
} from '@prisma/client';

import { randomUUID } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { AddOrganizationMemberDto } from './dto/add-organization-member.dto';
import { UpdateOrganizationMemberRoleDto } from './dto/update-organization-member-role.dto';

type Transaction = Prisma.TransactionClient;

@Injectable()
export class OrganizationService {
  constructor(private readonly prisma: PrismaService) {}

  private createSlug(name: string): string {
    const base = name
      .trim()
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60);

    return `${base || 'organization'}-${randomUUID().slice(0, 8)}`;
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  /**
   * Lock the organization row before performing membership mutations.
   * This serializes ownership and membership changes within an organization.
   */
  private async lockOrganization(
    tx: Transaction,
    organizationId: string,
  ) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "Organization"
      WHERE "id" = ${organizationId}::uuid
      FOR UPDATE
    `;

    if (rows.length === 0) {
      throw new NotFoundException('Organization not found.');
    }

    const organization = await tx.organization.findUnique({
      where: { id: organizationId },
      select: {
        id: true,
        name: true,
        status: true,
      },
    });

    if (!organization || organization.status !== 'ACTIVE') {
      throw new NotFoundException('Organization not found.');
    }

    return organization;
  }

  private async requireActorMembership(
    tx: Pick<Transaction, 'organizationMembership'>,
    organizationId: string,
    userId: string,
    allowedRoles: OrganizationRole[],
  ) {
    const membership = await tx.organizationMembership.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId,
        },
      },
    });

    if (
      !membership ||
      membership.status !== OrganizationMembershipStatus.ACTIVE
    ) {
      throw new ForbiddenException(
        'You do not have active membership in this organization.',
      );
    }

    if (!allowedRoles.includes(membership.role)) {
      throw new ForbiddenException(
        'You do not have permission to perform this operation.',
      );
    }

    return membership;
  }

  private async writeAudit(
    tx: Transaction,
    input: {
      organizationId: string;
      actorUserId: string | null;
      action: string;
      entityType: string;
      entityId?: string;
      before?: Prisma.InputJsonValue;
      after?: Prisma.InputJsonValue;
      metadata?: Prisma.InputJsonValue;
    },
  ) {
    await tx.organizationAuditEvent.create({
      data: {
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        before: input.before,
        after: input.after,
        metadata: input.metadata,
      },
    });
  }

  /**
   * Create an organization and assign its creator as OWNER.
   */
  async create(userId: string, dto: CreateOrganizationDto) {
    const name = dto.name.trim();

    if (name.length < 2) {
      throw new BadRequestException(
        'Organization name must contain at least two characters.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          isActive: true,
        },
      });

      if (!user || !user.isActive) {
        throw new ForbiddenException(
          'An active user account is required to create an organization.',
        );
      }

      const organization = await tx.organization.create({
        data: {
          name,
          slug: this.createSlug(name),
          status: 'ACTIVE',
          ownerAssignmentRequired: false,
          memberships: {
            create: {
              userId,
              role: OrganizationRole.OWNER,
              status: OrganizationMembershipStatus.ACTIVE,
              assignmentSource: 'ORGANIZATION_CREATION',
              assignmentNote:
                'The creating user was assigned as the initial organization owner.',
            },
          },
        },
        include: {
          memberships: {
            where: { userId },
            select: {
              id: true,
              role: true,
              status: true,
              assignmentSource: true,
              createdAt: true,
            },
          },
          _count: {
            select: {
              campaigns: true,
            },
          },
        },
      });

      await this.writeAudit(tx, {
        organizationId: organization.id,
        actorUserId: userId,
        action: 'ORGANIZATION_CREATED',
        entityType: 'Organization',
        entityId: organization.id,
        after: {
          name: organization.name,
          slug: organization.slug,
          initialOwnerUserId: userId,
        },
      });

      return organization;
    });
  }

  /**
   * Return organizations to which the user has active membership.
   */
  async findAllForUser(userId: string) {
    return this.prisma.organization.findMany({
      where: {
        status: 'ACTIVE',
        memberships: {
          some: {
            userId,
            status: OrganizationMembershipStatus.ACTIVE,
          },
        },
      },
      include: {
        memberships: {
          where: {
            userId,
            status: OrganizationMembershipStatus.ACTIVE,
          },
          select: {
            id: true,
            role: true,
            status: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            campaigns: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Return one organization only when the user has active membership.
   */
  async findOneForUser(userId: string, organizationId: string) {
    const organization = await this.prisma.organization.findFirst({
      where: {
        id: organizationId,
        status: 'ACTIVE',
        memberships: {
          some: {
            userId,
            status: OrganizationMembershipStatus.ACTIVE,
          },
        },
      },
      include: {
        memberships: {
          where: {
            userId,
            status: OrganizationMembershipStatus.ACTIVE,
          },
          select: {
            id: true,
            role: true,
            status: true,
            createdAt: true,
          },
        },
        campaigns: {
          select: {
            id: true,
            name: true,
            positionType: true,
            status: true,
            electionYear: true,
            createdAt: true,
            _count: {
              select: {
                personnel: true,
                activities: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
        },
        _count: {
          select: {
            campaigns: true,
          },
        },
      },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found.');
    }

    return organization;
  }

  /**
   * List the organization member directory.
   * All active organization members may view the directory.
   */
  async findMembersForUser(
    userId: string,
    organizationId: string,
  ) {
    await this.requireActorMembership(
      this.prisma,
      organizationId,
      userId,
      [
        OrganizationRole.OWNER,
        OrganizationRole.ADMIN,
        OrganizationRole.MEMBER,
      ],
    );

    return this.prisma.organizationMembership.findMany({
      where: {
        organizationId,
      },
      select: {
        id: true,
        role: true,
        status: true,
        assignmentSource: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            isActive: true,
            emailVerifiedAt: true,
          },
        },
      },
      orderBy: [
        { role: 'asc' },
        { createdAt: 'asc' },
      ],
    });
  }

  /**
   * Add an already registered user to the organization.
   * This does not grant access to any campaign.
   */
  async addExistingMember(
    actorUserId: string,
    organizationId: string,
    dto: AddOrganizationMemberDto,
  ) {
    const email = this.normalizeEmail(dto.email);
    const requestedRole = dto.role ?? OrganizationRole.MEMBER;

    return this.prisma.$transaction(async (tx) => {
      await this.lockOrganization(tx, organizationId);

      const actor = await this.requireActorMembership(
        tx,
        organizationId,
        actorUserId,
        [OrganizationRole.OWNER, OrganizationRole.ADMIN],
      );

      if (
        requestedRole === OrganizationRole.OWNER &&
        actor.role !== OrganizationRole.OWNER
      ) {
        throw new ForbiddenException(
          'Only the organization owner can assign ownership.',
        );
      }

      if (
        requestedRole === OrganizationRole.ADMIN &&
        actor.role !== OrganizationRole.OWNER
      ) {
        throw new ForbiddenException(
          'Only the organization owner can appoint administrators.',
        );
      }

      const user = await tx.user.findUnique({
        where: { email },
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
        },
      });

      if (!user) {
        throw new NotFoundException(
          'No registered account exists with this email. Send an invitation instead.',
        );
      }

      if (!user.isActive) {
        throw new BadRequestException(
          'This user account is inactive.',
        );
      }

      const existing = await tx.organizationMembership.findUnique({
        where: {
          organizationId_userId: {
            organizationId,
            userId: user.id,
          },
        },
      });

      if (existing) {
        if (existing.status === OrganizationMembershipStatus.SUSPENDED) {
          throw new ConflictException(
            'This user already has a suspended membership. Reactivate it instead.',
          );
        }

        throw new ConflictException(
          'This user is already a member of the organization.',
        );
      }

      const membership = await tx.organizationMembership.create({
        data: {
          organizationId,
          userId: user.id,
          role: requestedRole,
          status: OrganizationMembershipStatus.ACTIVE,
          assignmentSource: 'MANUAL',
          assignmentNote: `Added by organization user ${actorUserId}.`,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      await this.writeAudit(tx, {
        organizationId,
        actorUserId,
        action: 'ORGANIZATION_MEMBER_ADDED',
        entityType: 'OrganizationMembership',
        entityId: membership.id,
        after: {
          userId: user.id,
          email: user.email,
          role: membership.role,
          status: membership.status,
        },
      });

      return membership;
    });
  }

  /**
   * Change a member's organization role.
   * Ownership cannot be changed through this endpoint.
   */
  async updateMemberRole(
    actorUserId: string,
    organizationId: string,
    memberId: string,
    dto: UpdateOrganizationMemberRoleDto,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockOrganization(tx, organizationId);

      const actor = await this.requireActorMembership(
        tx,
        organizationId,
        actorUserId,
        [OrganizationRole.OWNER, OrganizationRole.ADMIN],
      );

      const target = await tx.organizationMembership.findFirst({
        where: {
          id: memberId,
          organizationId,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      if (!target) {
        throw new NotFoundException('Organization member not found.');
      }

      if (target.role === OrganizationRole.OWNER) {
        throw new ForbiddenException(
          'Ownership can only be changed through ownership transfer.',
        );
      }

      if (actor.role === OrganizationRole.ADMIN) {
        if (
          target.role !== OrganizationRole.MEMBER ||
          dto.role !== OrganizationRole.MEMBER
        ) {
          throw new ForbiddenException(
            'Administrators may only manage MEMBER roles.',
          );
        }
      }

      if (
        dto.role === OrganizationRole.OWNER
      ) {
        throw new BadRequestException(
          'Use the ownership transfer operation to appoint an owner.',
        );
      }

      if (
        dto.role === OrganizationRole.ADMIN &&
        actor.role !== OrganizationRole.OWNER
      ) {
        throw new ForbiddenException(
          'Only the organization owner can appoint administrators.',
        );
      }

      if (target.role === dto.role) {
        throw new ConflictException(
          'The member already has this role.',
        );
      }

      const updated = await tx.organizationMembership.update({
        where: { id: target.id },
        data: {
          role: dto.role,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      await this.writeAudit(tx, {
        organizationId,
        actorUserId,
        action: 'ORGANIZATION_MEMBER_ROLE_CHANGED',
        entityType: 'OrganizationMembership',
        entityId: target.id,
        before: {
          role: target.role,
        },
        after: {
          role: updated.role,
        },
      });

      return updated;
    });
  }

  /**
   * Suspend a member without deleting their membership history.
   */
  async suspendMember(
    actorUserId: string,
    organizationId: string,
    memberId: string,
  ) {
    return this.changeMemberStatus(
      actorUserId,
      organizationId,
      memberId,
      OrganizationMembershipStatus.SUSPENDED,
    );
  }

  /**
   * Reactivate a suspended organization member.
   */
  async reactivateMember(
    actorUserId: string,
    organizationId: string,
    memberId: string,
  ) {
    return this.changeMemberStatus(
      actorUserId,
      organizationId,
      memberId,
      OrganizationMembershipStatus.ACTIVE,
    );
  }

  private async changeMemberStatus(
    actorUserId: string,
    organizationId: string,
    memberId: string,
    newStatus: OrganizationMembershipStatus,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockOrganization(tx, organizationId);

      const actor = await this.requireActorMembership(
        tx,
        organizationId,
        actorUserId,
        [OrganizationRole.OWNER, OrganizationRole.ADMIN],
      );

      const target = await tx.organizationMembership.findFirst({
        where: {
          id: memberId,
          organizationId,
        },
      });

      if (!target) {
        throw new NotFoundException('Organization member not found.');
      }

      if (target.role === OrganizationRole.OWNER) {
        throw new ForbiddenException(
          'The organization owner cannot be suspended or reactivated through member management.',
        );
      }

      if (
        actor.role === OrganizationRole.ADMIN &&
        target.role !== OrganizationRole.MEMBER
      ) {
        throw new ForbiddenException(
          'Administrators may only manage MEMBER accounts.',
        );
      }

      if (target.status === newStatus) {
        throw new ConflictException(
          `This member is already ${newStatus.toLowerCase()}.`,
        );
      }

      if (
        newStatus === OrganizationMembershipStatus.ACTIVE &&
        target.status !== OrganizationMembershipStatus.SUSPENDED
      ) {
        throw new BadRequestException(
          'Only suspended memberships can be reactivated.',
        );
      }

      const updated = await tx.organizationMembership.update({
        where: { id: target.id },
        data: {
          status: newStatus,
        },
      });

      await this.writeAudit(tx, {
        organizationId,
        actorUserId,
        action:
          newStatus === OrganizationMembershipStatus.SUSPENDED
            ? 'ORGANIZATION_MEMBER_SUSPENDED'
            : 'ORGANIZATION_MEMBER_REACTIVATED',
        entityType: 'OrganizationMembership',
        entityId: target.id,
        before: {
          status: target.status,
          role: target.role,
        },
        after: {
          status: updated.status,
          role: updated.role,
        },
      });

      return updated;
    });
  }

  /**
   * Remove a member.
   * The audit event retains the removed membership's identity and previous state.
   */
  async removeMember(
    actorUserId: string,
    organizationId: string,
    memberId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockOrganization(tx, organizationId);

      const actor = await this.requireActorMembership(
        tx,
        organizationId,
        actorUserId,
        [OrganizationRole.OWNER, OrganizationRole.ADMIN],
      );

      const target = await tx.organizationMembership.findFirst({
        where: {
          id: memberId,
          organizationId,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      if (!target) {
        throw new NotFoundException('Organization member not found.');
      }

      if (target.role === OrganizationRole.OWNER) {
        throw new ForbiddenException(
          'The organization owner cannot be removed.',
        );
      }

      if (
        actor.role === OrganizationRole.ADMIN &&
        target.role !== OrganizationRole.MEMBER
      ) {
        throw new ForbiddenException(
          'Administrators may only remove MEMBER accounts.',
        );
      }

      await this.writeAudit(tx, {
        organizationId,
        actorUserId,
        action: 'ORGANIZATION_MEMBER_REMOVED',
        entityType: 'OrganizationMembership',
        entityId: target.id,
        before: {
          userId: target.userId,
          email: target.user.email,
          role: target.role,
          status: target.status,
        },
      });

      await tx.organizationMembership.delete({
        where: { id: target.id },
      });

      return {
        message: 'Organization member removed successfully.',
      };
    });
  }

  /**
   * Transfer ownership to another active organization member.
   * The previous owner becomes an ADMIN.
   */
  async transferOwnership(
    actorUserId: string,
    organizationId: string,
    targetMemberId: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await this.lockOrganization(tx, organizationId);

      const currentOwner = await this.requireActorMembership(
        tx,
        organizationId,
        actorUserId,
        [OrganizationRole.OWNER],
      );

      const target = await tx.organizationMembership.findFirst({
        where: {
          id: targetMemberId,
          organizationId,
          status: OrganizationMembershipStatus.ACTIVE,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      if (!target) {
        throw new NotFoundException(
          'The target must be an active organization member.',
        );
      }

      if (target.userId === actorUserId) {
        throw new BadRequestException(
          'You are already the organization owner.',
        );
      }

      const ownerCount = await tx.organizationMembership.count({
        where: {
          organizationId,
          role: OrganizationRole.OWNER,
          status: OrganizationMembershipStatus.ACTIVE,
        },
      });

      if (ownerCount !== 1) {
        throw new ConflictException(
          'Ownership cannot be transferred until the organization has exactly one active owner.',
        );
      }

      await tx.organizationMembership.update({
        where: { id: currentOwner.id },
        data: {
          role: OrganizationRole.ADMIN,
        },
      });

      const newOwner = await tx.organizationMembership.update({
        where: { id: target.id },
        data: {
          role: OrganizationRole.OWNER,
          assignmentSource: 'OWNERSHIP_TRANSFER',
          assignmentNote: `Ownership transferred by user ${actorUserId}.`,
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      await tx.organization.update({
        where: { id: organizationId },
        data: {
          ownerAssignmentRequired: false,
        },
      });

      await this.writeAudit(tx, {
        organizationId,
        actorUserId,
        action: 'ORGANIZATION_OWNERSHIP_TRANSFERRED',
        entityType: 'Organization',
        entityId: organizationId,
        before: {
          ownerUserId: actorUserId,
          newOwnerUserId: target.userId,
        },
        after: {
          ownerUserId: target.userId,
          previousOwnerRole: OrganizationRole.ADMIN,
        },
      });

      return {
        message: 'Organization ownership transferred successfully.',
        newOwner,
      };
    });
  }

  /**
   * Return the most recent organization audit events.
   */
  async findAuditEvents(
    userId: string,
    organizationId: string,
  ) {
    await this.requireActorMembership(
      this.prisma,
      organizationId,
      userId,
      [
        OrganizationRole.OWNER,
        OrganizationRole.ADMIN,
        OrganizationRole.MEMBER,
      ],
    );

    return this.prisma.organizationAuditEvent.findMany({
      where: {
        organizationId,
      },
      include: {
        actorUser: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 100,
    });
  }
}
