import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { AssignTaskDto } from './dto/assign-task.dto';

@Controller('campaigns/:campaignId/tasks')
@UseGuards(JwtAuthGuard)
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  list(
    @Param('campaignId') campaignId: string,
    @Req() req: any,
    @Query('deleted') deleted?: string,
  ) {
    return this.tasks.list(campaignId, req.user.id, deleted === 'true');
  }

  @Get('my-tasks')
  myTasks(@Param('campaignId') campaignId: string, @Req() req: any) {
    return this.tasks.myTasks(campaignId, req.user.id);
  }

  @Get(':taskId')
  findOne(
    @Param('campaignId') campaignId: string,
    @Param('taskId') taskId: string,
    @Req() req: any,
  ) {
    return this.tasks.findOne(campaignId, taskId, req.user.id);
  }

  @Post()
  create(
    @Param('campaignId') campaignId: string,
    @Req() req: any,
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasks.create(campaignId, req.user.id, dto);
  }

  @Patch(':taskId')
  update(
    @Param('campaignId') campaignId: string,
    @Param('taskId') taskId: string,
    @Req() req: any,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasks.update(campaignId, taskId, req.user.id, dto);
  }

  @Post(':taskId/assignments')
  assign(
    @Param('campaignId') campaignId: string,
    @Param('taskId') taskId: string,
    @Req() req: any,
    @Body() dto: AssignTaskDto,
  ) {
    return this.tasks.assign(campaignId, taskId, req.user.id, dto);
  }

  @Delete(':taskId/assignments/:assignmentId')
  unassign(
    @Param('campaignId') campaignId: string,
    @Param('taskId') taskId: string,
    @Param('assignmentId') assignmentId: string,
    @Req() req: any,
  ) {
    return this.tasks.unassign(campaignId, taskId, assignmentId, req.user.id);
  }

  @Delete(':taskId')
  softDelete(
    @Param('campaignId') campaignId: string,
    @Param('taskId') taskId: string,
    @Req() req: any,
    @Body() body: { reason?: string },
  ) {
    return this.tasks.softDelete(campaignId, taskId, req.user.id, body?.reason);
  }

  @Patch(':taskId/restore')
  restore(
    @Param('campaignId') campaignId: string,
    @Param('taskId') taskId: string,
    @Req() req: any,
  ) {
    return this.tasks.restore(campaignId, taskId, req.user.id);
  }
}