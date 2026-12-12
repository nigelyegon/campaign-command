// src/field-operations/tasks/tasks.controller.ts

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../../auth/strategies/jwt.strategy';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { AssignTaskDto } from './dto/assign-task.dto';

type AuthedRequest = { user: AuthenticatedUser };

@Controller('campaigns/:campaignId/tasks')
@UseGuards(JwtAuthGuard)
export class TasksController {
    constructor(private readonly tasks: TasksService) { }

    @Get()
    list(
        @Param('campaignId') campaignId: string,
        @Req() req: AuthedRequest,
        @Query('deleted') deleted?: string,
    ) {
        return this.tasks.list(campaignId, req.user.userId, deleted === 'true');
    }

    @Get('my-tasks')
    myTasks(
        @Param('campaignId') campaignId: string,
        @Req() req: AuthedRequest,
    ) {
        return this.tasks.myTasks(campaignId, req.user.userId);
    }

    @Get(':taskId')
    findOne(
        @Param('campaignId', ParseUUIDPipe) campaignId: string,
        @Param('taskId', ParseUUIDPipe) taskId: string,
        @Req() req: AuthedRequest,
    ) {
        return this.tasks.findOne(campaignId, taskId, req.user.userId);
    }

    @Post()
    create(
        @Param('campaignId') campaignId: string,
        @Req() req: AuthedRequest,
        @Body() dto: CreateTaskDto,
    ) {
        return this.tasks.create(campaignId, req.user.userId, dto);
    }

    @Patch(':taskId')
    update(
        @Param('campaignId') campaignId: string,
        @Param('taskId') taskId: string,
        @Req() req: AuthedRequest,
        @Body() dto: UpdateTaskDto,
    ) {
        return this.tasks.update(campaignId, taskId, req.user.userId, dto);
    }

    @Post(':taskId/assignments')
    assign(
        @Param('campaignId') campaignId: string,
        @Param('taskId') taskId: string,
        @Req() req: AuthedRequest,
        @Body() dto: AssignTaskDto,
    ) {
        return this.tasks.assign(campaignId, taskId, req.user.userId, dto);
    }

    @Delete(':taskId/assignments/:assignmentId')
    unassign(
        @Param('campaignId') campaignId: string,
        @Param('taskId') taskId: string,
        @Param('assignmentId') assignmentId: string,
        @Req() req: AuthedRequest,
    ) {
        return this.tasks.unassign(
            campaignId,
            taskId,
            assignmentId,
            req.user.userId,
        );
    }

    @Delete(':taskId')
    softDelete(
        @Param('campaignId') campaignId: string,
        @Param('taskId') taskId: string,
        @Req() req: AuthedRequest,
        @Body() body: { reason?: string },
    ) {
        return this.tasks.softDelete(
            campaignId,
            taskId,
            req.user.userId,
            body?.reason,
        );
    }

    @Patch(':taskId/restore')
    restore(
        @Param('campaignId') campaignId: string,
        @Param('taskId') taskId: string,
        @Req() req: AuthedRequest,
    ) {
        return this.tasks.restore(campaignId, taskId, req.user.userId);
    }
}