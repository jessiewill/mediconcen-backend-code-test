import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  Unique,
} from 'typeorm';

@Entity('user_mappings')
@Unique('uq_user_mappings_pair', ['id1', 'id2'])
export class UserMapping {
  @PrimaryColumn({
    name: 'user_id',
    type: 'char',
    length: 36,
    charset: 'ascii',
    collation: 'ascii_bin',
  })
  userId!: string;

  @Column({
    type: 'varchar',
    length: 128,
    collation: 'utf8mb4_0900_bin',
  })
  id1!: string;

  @Column({
    type: 'varchar',
    length: 128,
    collation: 'utf8mb4_0900_bin',
  })
  id2!: string;

  @CreateDateColumn({
    name: 'created_at',
    type: 'datetime',
    precision: 6,
    default: () => 'CURRENT_TIMESTAMP(6)',
  })
  createdAt!: Date;
}
