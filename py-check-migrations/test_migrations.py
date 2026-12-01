from io import StringIO

import pytest
from django.core.management import call_command


@pytest.mark.django_db
def test_no_missing_or_conflicting_migrations():
    output = StringIO()
    try:
        call_command('makemigrations', '--check', '--dry-run', stdout=output, stderr=output)
    except SystemExit:
        pytest.fail(f'A model change has no migration. Run `./manage makemigrations`.\n{output.getvalue()}')
