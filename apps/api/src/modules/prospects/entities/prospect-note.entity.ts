import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../../common/entities/base.entity';
import { Prospect } from './prospect.entity';
import { User } from '../../users/entities/user.entity';

@Entity('prospect_notes')
@Index('idx_prospect_notes_prospect_id', ['prospectId'])
@Index('idx_prospect_notes_created_by', ['createdById'])
export class ProspectNote extends BaseEntity {
  @Column({ name: 'prospect_id', type: 'uuid' })
  @Index('idx_prospect_notes_prospect_id_fk')
  prospectId!: string;

  @Column({ name: 'content', type: 'text' })
  content!: string;

  @Column({ name: 'created_by_id', type: 'uuid' })
  @Index('idx_prospect_notes_created_by_fk')
  createdById!: string;

  @ManyToOne(() => Prospect, (prospect) => prospect.notes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'prospect_id' })
  prospect!: Prospect;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy!: User;
}
