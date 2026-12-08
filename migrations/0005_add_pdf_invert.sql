-- pdf 反色：auto=跟随主题（暗色反色）；on=强制反色；off=强制原色
ALTER TABLE reading_settings ADD COLUMN pdf_invert TEXT NOT NULL DEFAULT 'auto' CHECK (pdf_invert IN ('auto', 'on', 'off'));
