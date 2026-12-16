import React, { useCallback } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { Modal, Tab } from 'semantic-ui-react';

import ManagersPane from './ManagersPane';
import BackgroundPane from './BackgroundPane';
import GeneralPane from './GeneralPane';
import CardPane from './CardPane';
import ZohoWebhookPane from './ZohoWebhookPane';
import GenericWebhookPane from './GenericWebhookPane';
import AiIntegrationPane from './AiIntegrationPane';

import styles from './ProjectSettingsModal.module.scss';

const ProjectSettingsModal = React.memo(
  ({
    name,
    projectId,
    canEditProject,
    memberCardDeletionEnabled,
    background,
    backgroundImage,
    isBackgroundImageUpdating,
    cardFields,
    zohoWebhooks,
    genericWebhooks,
    zohoConnection,
    managers,
    allUsers,
    currentUser,
    projectBoards,
    currentBoardUsers,
    onUpdate,
    onBackgroundImageUpdate,
    onDelete,
    onManagerCreate,
    onManagerDelete,
    onClose,
  }) => {
    const [t] = useTranslation();

    const handleBackgroundUpdate = useCallback(
      (newBackground) => {
        onUpdate({
          background: newBackground,
        });
      },
      [onUpdate],
    );

    const handleBackgroundImageDelete = useCallback(() => {
      onUpdate({
        backgroundImage: null,
      });
    }, [onUpdate]);

    const panes = canEditProject
      ? [
          {
            menuItem: t('common.general', {
              context: 'title',
            }),
            render: () => (
              <GeneralPane
                name={name}
                onUpdate={onUpdate}
                onDelete={onDelete}
                memberCardDeletionEnabled={memberCardDeletionEnabled}
              />
            ),
          },
          {
            menuItem: t('common.card', {
              context: 'title',
            }),
            render: () => <CardPane defaultFields={cardFields} onUpdate={onUpdate} />,
          },
          {
            menuItem: t('common.managers', {
              context: 'title',
            }),
            render: () => (
              <ManagersPane
                items={managers}
                allUsers={allUsers}
                onCreate={onManagerCreate}
                onDelete={onManagerDelete}
              />
            ),
          },
          {
            menuItem: t('common.aiIntegration'),
            render: () => <AiIntegrationPane projectId={projectId} />,
          },
          {
            menuItem: t('common.background', {
              context: 'title',
            }),
            render: () => (
              <BackgroundPane
                item={background}
                imageCoverUrl={backgroundImage && backgroundImage.coverUrl}
                isImageUpdating={isBackgroundImageUpdating}
                onUpdate={handleBackgroundUpdate}
                onImageUpdate={onBackgroundImageUpdate}
                onImageDelete={handleBackgroundImageDelete}
              />
            ),
          },
        ]
      : [];

    if (!canEditProject || currentUser?.isAdmin) {
      panes.splice(canEditProject ? 4 : 0, 0, {
        menuItem: 'Zoho Webhook',
        render: () => (
          <ZohoWebhookPane
            projectId={projectId}
            items={zohoWebhooks}
            zohoConnection={zohoConnection}
            boards={projectBoards}
            users={currentBoardUsers}
            currentUser={currentUser}
            onUpdate={onUpdate}
          />
        ),
      });
      panes.splice(canEditProject ? 5 : 1, 0, {
        menuItem: 'Generic Webhook',
        render: () => (
          <GenericWebhookPane
            items={genericWebhooks}
            boards={projectBoards}
            currentUser={currentUser}
            onUpdate={onUpdate}
          />
        ),
      });
    }

    // Admins who don't manage the project can still configure its AI integration
    if (!canEditProject && currentUser?.isAdmin) {
      panes.unshift({
        menuItem: t('common.aiIntegration'),
        render: () => <AiIntegrationPane projectId={projectId} />,
      });
    }

    return (
      <Modal open closeIcon centered={false} className={styles.wrapper} onClose={onClose}>
        <Modal.Content>
          <Tab
            menu={{
              secondary: true,
              pointing: true,
              className: styles.tabMenu,
            }}
            panes={panes}
          />
        </Modal.Content>
      </Modal>
    );
  },
);

ProjectSettingsModal.propTypes = {
  name: PropTypes.string.isRequired,
  projectId: PropTypes.string.isRequired,
  canEditProject: PropTypes.bool.isRequired,
  memberCardDeletionEnabled: PropTypes.bool.isRequired,
  /* eslint-disable react/forbid-prop-types */
  background: PropTypes.object,
  backgroundImage: PropTypes.object,
  cardFields: PropTypes.array.isRequired,
  zohoWebhooks: PropTypes.array.isRequired,
  genericWebhooks: PropTypes.array.isRequired,
  zohoConnection: PropTypes.object, // eslint-disable-line react/forbid-prop-types
  /* eslint-enable react/forbid-prop-types */
  isBackgroundImageUpdating: PropTypes.bool.isRequired,
  /* eslint-disable react/forbid-prop-types */
  managers: PropTypes.array.isRequired,
  allUsers: PropTypes.array.isRequired,
  currentUser: PropTypes.object,
  projectBoards: PropTypes.array.isRequired,
  currentBoardUsers: PropTypes.array.isRequired,
  /* eslint-enable react/forbid-prop-types */
  onUpdate: PropTypes.func.isRequired,
  onBackgroundImageUpdate: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onManagerCreate: PropTypes.func.isRequired,
  onManagerDelete: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

ProjectSettingsModal.defaultProps = {
  background: undefined,
  backgroundImage: undefined,
  currentUser: undefined,
  zohoConnection: undefined,
};

export default ProjectSettingsModal;
