-- Allow the same LeetCode username to be linked from more than one account.
-- Previously `profiles.leetcode_username` was unique, which made saving settings
-- fail with a raw "duplicate key value violates unique constraint" error when a
-- user had two accounts.
alter table public.profiles drop constraint if exists profiles_leetcode_username_key;
