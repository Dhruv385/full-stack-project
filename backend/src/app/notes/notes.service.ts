import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model, Types } from 'mongoose';
import { CreateNoteDto } from './dto/create-note.dto';
import { UpdateNoteDto } from './dto/update-note.dto';
import { Note } from './note.schema';

type NoteDocument = HydratedDocument<Note>;

@Injectable()
export class NotesService {
  constructor(
    @InjectModel(Note.name)
    private readonly noteModel: Model<Note>,
  ) {}

  async listForUser(userId: string) {
    const notes = await this.noteModel
      .find({ owner: this.toObjectId(userId) })
      .sort({ updatedAt: -1 })
      .exec();

    return notes.map((note) => this.toResponse(note));
  }

  async createForUser(userId: string, dto: CreateNoteDto) {
    const title = dto.title.trim();
    if (!title) throw new BadRequestException('Title cannot be empty');

    const note = await this.noteModel.create({
      owner: this.toObjectId(userId),
      title,
      body: dto.body?.trim() ?? '',
    });

    return this.toResponse(note);
  }

  async updateForUser(userId: string, noteId: string, dto: UpdateNoteDto) {
    const updates: UpdateNoteDto = {};

    if (dto.title !== undefined) {
      const title = dto.title.trim();
      if (!title) throw new BadRequestException('Title cannot be empty');
      updates.title = title;
    }

    if (dto.body !== undefined) {
      updates.body = dto.body.trim();
    }

    if (Object.keys(updates).length === 0) {
      throw new BadRequestException('Provide a title or body to update');
    }

    const note = await this.noteModel
      .findOneAndUpdate(
        {
          _id: this.toObjectId(noteId),
          owner: this.toObjectId(userId),
        },
        { $set: updates },
        { new: true, runValidators: true },
      )
      .exec();

    if (!note) throw new NotFoundException('Note not found');
    return this.toResponse(note);
  }

  async deleteForUser(userId: string, noteId: string): Promise<void> {
    const result = await this.noteModel
      .deleteOne({
        _id: this.toObjectId(noteId),
        owner: this.toObjectId(userId),
      })
      .exec();

    if (result.deletedCount !== 1) {
      throw new NotFoundException('Note not found');
    }
  }

  private toObjectId(value: string): Types.ObjectId {
    if (!/^[\da-f]{24}$/i.test(value)) {
      throw new BadRequestException('Invalid ID');
    }
    return new Types.ObjectId(value);
  }

  private toResponse(note: NoteDocument) {
    return {
      id: note._id.toString(),
      title: note.title,
      body: note.body,
      createdAt: note.createdAt,
      updatedAt: note.updatedAt,
    };
  }
}
