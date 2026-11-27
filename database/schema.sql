CREATE TABLE user_mappings (
    user_id CHAR(36)
        CHARACTER SET ascii
        COLLATE ascii_bin
        NOT NULL,
    id1 VARCHAR(128) NOT NULL,
    id2 VARCHAR(128) NOT NULL,
    created_at DATETIME(6)
        NOT NULL
        DEFAULT CURRENT_TIMESTAMP(6),

    PRIMARY KEY (user_id),
    CONSTRAINT uq_user_mappings_pair UNIQUE (id1, id2)
)
ENGINE = InnoDB
DEFAULT CHARACTER SET = utf8mb4
COLLATE = utf8mb4_0900_bin;