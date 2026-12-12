import { Module } from '@nestjs/common';
import { TasksModule } from './tasks/tasks.module';
import { FieldReportsModule } from './field-reports/field-reports.module';

@Module({
  imports: [TasksModule, FieldReportsModule],
})
export class FieldOperationsModule {}