-- The lamp type that the site starts with got a clearer name. One that the owner renamed stays as it is.
update products set name = 'Cloud night lamp' where studio = 'name-lamp' and name = 'Name lamp';
