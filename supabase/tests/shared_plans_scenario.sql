\set ON_ERROR_STOP 0
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c');
set role authenticated;
-- Kru (a) creates a plan and adds a place
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select id as plan, invite_token as token from create_shared_plan('Thailand in April', 'Kru', '2027-04-10', '2027-04-20') \gset
insert into plan_places (plan_id, added_by_name, place) values (:'plan', 'Kru', '{"place":"Phuket"}');
-- Arjun (b) before joining: sees nothing, cannot add, wrong token fails
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select 'b sees plans before join', count(*) from shared_plans;
select 'b sees places before join', count(*) from plan_places;
insert into plan_places (plan_id, added_by_name, place) values (:'plan', 'Arjun', '{"place":"Krabi"}');
select 'invite wrong token', count(*) from plan_invite(:'plan', 'nope');
select 'invite preview', * from plan_invite(:'plan', :'token');
select join_plan(:'plan', 'nope', 'Arjun');
select 'join ok', (join_plan(:'plan', :'token', 'Arjun')).name;
insert into plan_places (plan_id, added_by_name, place) values (:'plan', 'Arjun', '{"place":"Krabi"}');
select 'b sees places after join', count(*) from plan_places;
select 'b sees token', count(*) from shared_plans where invite_token = :'token';
-- Arjun can't edit or delete Kru's place, can edit own, can't spoof added_by
update plan_places set place = '{"place":"hacked"}' where place->>'place' = 'Phuket';
delete from plan_places where place->>'place' = 'Phuket';
select 'phuket intact', count(*) from plan_places where place->>'place' = 'Phuket';
update plan_places set place = '{"place":"Krabi Town"}' where place->>'place' = 'Krabi';
select 'own edit', count(*) from plan_places where place->>'place' = 'Krabi Town';
insert into plan_places (plan_id, added_by, added_by_name, place) values (:'plan', '00000000-0000-0000-0000-00000000000a', 'Kru', '{"place":"spoof"}');
update shared_plans set name = 'mine now';
select 'name unchanged', name from shared_plans;
select reset_invite(:'plan');
-- Stranger (c) with no token sees nothing
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select 'c sees', (select count(*) from shared_plans), (select count(*) from plan_places), (select count(*) from plan_members);
-- Kru removes Arjun's place, resets link; old token stops working
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
delete from plan_places where place->>'place' = 'Krabi Town';
select 'after owner delete', count(*) from plan_places;
select 'new token differs', reset_invite(:'plan') <> :'token';
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select join_plan(:'plan', :'token', 'Late');
-- anon role cannot call anything
reset role; set role anon;
select plan_invite(:'plan', :'token');
reset role; set role authenticated; set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
insert into plan_places (plan_id, added_by_name, place) values (:'plan', 'Kru', '{"place":"Name spoof"}');
select 'stamped name', added_by_name from plan_places where place->>'place' = 'Name spoof';
