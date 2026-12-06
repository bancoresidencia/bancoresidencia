'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ListManager } from '@/components/ListManager';
import { PageContainer } from '@/components/ui';
import { useStudentData } from '@/context/StudentDataContext';
import { QuestionList } from '@/types';

export default function ListasPage() {
  const router = useRouter();
  const {
    folders,
    lists,
    createFolder,
    renameFolder,
    deleteFolder,
    createListWithFilters,
    editList,
    deleteList
  } = useStudentData();

  const handleContinueList = (list: QuestionList) => {
    router.push(`/questoes?listId=${encodeURIComponent(list.id)}`);
  };

  return (
    <PageContainer>
      <ListManager
        folders={folders}
        lists={lists}
        onCreateFolder={createFolder}
        onRenameFolder={renameFolder}
        onDeleteFolder={deleteFolder}
        onCreateListWithFilters={createListWithFilters}
        onEditList={editList}
        onDeleteList={deleteList}
        onContinueList={handleContinueList}
      />
    </PageContainer>
  );
}

