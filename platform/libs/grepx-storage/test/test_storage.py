# Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
# This file is part of the GrepX platform and is proprietary and confidential.
# Unauthorised copying, use, modification or distribution is strictly prohibited.

"""Files moved to the cloud keep opening: every kept file copied under its own key (checked, skipped when there,
staged uploads left out), and while the move is under way a read falls back to the old disk."""
from grepx_storage import FallbackStorage, LocalStorage, copy_all


def test_files_move_to_another_store_under_the_same_keys_and_old_ones_still_open(tmp_path):
    disk, cloud = LocalStorage(tmp_path / "disk"), LocalStorage(tmp_path / "cloud")
    disk.put("file/ab/ab12.jpg", b"photo-1")
    disk.put("file/cd/cd34.pdf", b"%PDF-1")
    disk.put("staged/tmp1", b"half an upload")
    both = FallbackStorage(cloud, disk)
    assert both.get("file/ab/ab12.jpg") == b"photo-1"                    # not copied yet: still opens from the disk
    out = copy_all(disk, cloud, report=lambda *_: None)
    assert (out["copied"], out["already"], out["failed"]) == (2, 0, [])
    assert cloud.get("file/cd/cd34.pdf") == b"%PDF-1" and not cloud.exists("staged/tmp1")
    assert copy_all(disk, cloud, report=lambda *_: None)["already"] == 2   # again: nothing copied twice
    both.put("file/ef/new.jpg", b"new")
    assert cloud.get("file/ef/new.jpg") == b"new" and disk.get("file/ef/new.jpg") is None   # new files go to the cloud
    both.delete("file/ab/ab12.jpg")
    assert both.get("file/ab/ab12.jpg") is None
