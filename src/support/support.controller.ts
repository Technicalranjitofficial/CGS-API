import { Controller, Get, Post, Put, Body, Param, Query, UseGuards, Request } from '@nestjs/common';
import { SupportService } from './support.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { ReplyTicketDto } from './dto/reply-ticket.dto';
import { UserGuard } from '../auth/guard/user.guard';
import { RolesGuard } from '../auth/guard/roles.guard';
import { Roles } from '../auth/decorator/roles.decorator';

@Controller('support')
@UseGuards(UserGuard)
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post('tickets')
  createTicket(@Request() req: any, @Body() dto: CreateTicketDto) {
    return this.supportService.createTicket(req.user.sub, dto);
  }

  @Get('tickets/mine')
  getMyTickets(@Request() req: any) {
    return this.supportService.getMyTickets(req.user.sub);
  }

  @Get('tickets')
  @UseGuards(RolesGuard)
  @Roles('SUPPORT', 'ADMIN', 'SUPER_ADMIN')
  findAll(@Query('status') status?: string) {
    return this.supportService.findAll(status);
  }

  @Get('tickets/:id')
  findOne(@Param('id') id: string, @Request() req: any) {
    return this.supportService.findOne(id, req.user.sub, req.user.role);
  }

  @Post('tickets/:id/reply')
  reply(@Param('id') id: string, @Request() req: any, @Body() dto: ReplyTicketDto) {
    return this.supportService.reply(id, req.user.sub, req.user.role, dto);
  }

  @Put('tickets/:id/status')
  @UseGuards(RolesGuard)
  @Roles('SUPPORT', 'ADMIN', 'SUPER_ADMIN')
  updateStatus(@Param('id') id: string, @Request() req: any, @Body('status') status: string) {
    return this.supportService.updateStatus(id, status, req.user.sub);
  }
}
