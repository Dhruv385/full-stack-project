import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  AuthedRequest,
  JwtAuthGuard,
} from '../../common/guards/jwt-auth.guard';
import { CreateNoteDto } from './dto/create-note.dto';
import { UpdateNoteDto } from './dto/update-note.dto';
import { NotesService } from './notes.service';
import { NotePermissionGuard, RequireNotePermission } from '../../common/guards/note-permission.guard';

@Controller('notes')
@UseGuards(JwtAuthGuard, NotePermissionGuard)
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get()
  @RequireNotePermission('readNotes')
  async list(@Req() req: AuthedRequest) {
    return { notes: await this.notes.listForUser(req.user!.sub) };
  }

  @Post()
  @RequireNotePermission('createNotes')
  async create(@Req() req: AuthedRequest, @Body() dto: CreateNoteDto) {
    return { note: await this.notes.createForUser(req.user!.sub, dto) };
  }

  @Patch(':id')
  @RequireNotePermission('updateNotes')
  async update(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateNoteDto,
  ) {
    return {
      note: await this.notes.updateForUser(req.user!.sub, id, dto),
    };
  }

  @Delete(':id')
  @RequireNotePermission('deleteNotes')
  @HttpCode(204)
  async delete(@Req() req: AuthedRequest, @Param('id') id: string) {
    await this.notes.deleteForUser(req.user!.sub, id);
  }
}
