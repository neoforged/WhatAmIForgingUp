create or replace function get_child_classes(cid int)
returns table (
	type int,
	depth int
) language sql as
$func$
with recursive parents(type, depth) as (
    select distinct child.type, 1
    from class_parents cp
    cross join lateral (
        select cd.type
        from class_defs cd
        where cd.id = cp.cls
        offset 0
    ) child
    where cp.parent = cid

    union

    select child.type, child.depth
    from parents p
    cross join lateral (
        select distinct cd.type, p.depth + 1 as depth
        from class_parents cp
        cross join lateral (
            select d.type
            from class_defs d
            where d.id = cp.cls
            offset 0
        ) cd
        where cp.parent = p.type
        offset 0
    ) child
)
select type, depth
from parents;
$func$
stable;
